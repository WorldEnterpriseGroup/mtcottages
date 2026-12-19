#!/usr/bin/env python3
"""Validate the canonical stay form and Logic App contract.

The application is intentionally rendered only by the Azure Function at
``stay.mtcottages.com``.  The marketing build must not emit a legacy
``apply.html`` artifact.  This check keeps the canonical HTML form aligned with
the Logic App request schema instead of maintaining two public copies of the
form.
"""

import ast
import json
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEGACY_HTML = ROOT / "dist" / "apply.html"
PROXY_HTML = ROOT / "infra" / "azure" / "apply-proxy" / "index.html"
LOGIC_APP = ROOT / "infra" / "azure" / "mtcottages-intake.definition.json"
FUNCTION_APP = ROOT / "infra" / "azure" / "apply-proxy" / "function_app.py"
FIELD_TAGS = {"input", "select", "textarea"}
VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}

# Waitlist mode (#63): the same form with every `data-inquiry-only` control hidden and
# disabled. What is left must stay inside the Logic App schema, include the consent
# box, and never include a sensitive or free-text field.
WAITLIST_REQUIRED = {"firstName", "lastName", "email", "preferredLocation", "moveInDate", "waitlistConsent", "intent"}
WAITLIST_SENSITIVE = {"employment", "monthlyBudget", "furnishedNeeds", "pets", "screeningConsent", "message", "homeSize"}

EXPECTED_SELECTS = {
    "duration": ["", "One to three months", "Three to twelve months", "A year or more", "Flexible / not sure"],
    # Only towns with a listed home, plus "Open to options" (#71).
    "preferredLocation": ["", "Marietta, OH", "Parkersburg, WV", "Ravenswood, WV", "Open to options"],
    "homeSize": ["", "Studio or one-bedroom", "Two-bedroom", "Three-bedroom", "Four-bedroom", "Open to options"],
    "stayType": ["", "Travel or healthcare assignment", "Work or relocation", "Insurance housing", "Family or furnished stay", "Research or fellowship", "Personal transition", "Something else"],
    "pets": ["", "No pets", "Yes — I’ll share details below", "Prefer to discuss"],
    "audience": ["", "Traveling nurse or healthcare worker", "Work or project crew", "Insurance-placed household", "Family or relocating household", "Student, researcher or fellow", "Something else"],
    "stayLength": ["", "Under a month", "1 to 3 months", "3 to 6 months", "6 to 12 months", "12 months or more"],
}


class ApplicationFormExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.form_depth = 0
        self.target_form_depth = None
        self.fields = []
        self.select_options = {}
        self._current_select_name = None
        self._current_option_value = None
        self._current_option_text = None
        self._stack = []  # (tag, is data-inquiry-only) for every open non-void element in the form

    @property
    def in_target_form(self):
        return self.target_form_depth is not None

    def handle_starttag(self, tag, attrs):
        attrs_dict = dict(attrs)
        if tag == "form":
            self.form_depth += 1
            if self.target_form_depth is None and "data-application-form" in attrs_dict:
                self.target_form_depth = self.form_depth
            return
        if not self.in_target_form:
            return
        marked = "data-inquiry-only" in attrs_dict
        inquiry_only = marked or any(flag for _, flag in self._stack)
        if tag not in VOID_TAGS:
            self._stack.append((tag, marked))
        if tag in FIELD_TAGS:
            name = attrs_dict.get("name")
            if name is None:
                return
            field_type = attrs_dict.get("type", "text") if tag == "input" else tag
            self.fields.append({"tag": tag, "name": name, "type": field_type, "required": "required" in attrs_dict, "inquiry_only": inquiry_only})
            if tag == "select":
                self._current_select_name = name
                self.select_options[name] = []
        elif tag == "option" and self._current_select_name is not None:
            self._current_option_value = attrs_dict.get("value")
            self._current_option_text = []

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag == "form":
            if self.in_target_form and self.form_depth == self.target_form_depth:
                self.target_form_depth = None
            self.form_depth = max(0, self.form_depth - 1)
            return
        if not self.in_target_form:
            return
        for position in range(len(self._stack) - 1, -1, -1):
            if self._stack[position][0] == tag:
                del self._stack[position:]
                break
        if tag == "select":
            self._current_select_name = None
        elif tag == "option" and self._current_option_text is not None:
            text = "".join(self._current_option_text).strip()
            value = self._current_option_value if self._current_option_value is not None else text
            self.select_options[self._current_select_name].append(value)
            self._current_option_value = None
            self._current_option_text = None

    def handle_data(self, data):
        if self._current_option_text is not None:
            self._current_option_text.append(data)


def _literal_strings(node: ast.AST) -> set:
    """Strings in a frozenset({...}) call, or a union (|) of such calls."""
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.BitOr):
        return _literal_strings(node.left) | _literal_strings(node.right)
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "frozenset" and len(node.args) == 1:
        return set(ast.literal_eval(node.args[0]))
    raise ValueError(f"unsupported CHOICE_FIELDS value at line {getattr(node, 'lineno', '?')}")


def function_choice_fields(path: Path) -> dict:
    """Read CHOICE_FIELDS from function_app.py without importing it (it needs the Azure SDK)."""
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    for statement in tree.body:
        if isinstance(statement, ast.Assign) and any(isinstance(target, ast.Name) and target.id == "CHOICE_FIELDS" for target in statement.targets):
            if not isinstance(statement.value, ast.Dict):
                raise ValueError("CHOICE_FIELDS is not a dict literal")
            return {ast.literal_eval(key): _literal_strings(value) for key, value in zip(statement.value.keys, statement.value.values)}
    raise ValueError("CHOICE_FIELDS not found")


def function_required_fields(path: Path) -> set:
    """Read REQUIRED_FIELDS from function_app.py, so the server never demands a field the form leaves optional."""
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    for statement in tree.body:
        if isinstance(statement, ast.Assign) and any(isinstance(target, ast.Name) and target.id == "REQUIRED_FIELDS" for target in statement.targets):
            return set(ast.literal_eval(statement.value))
    raise ValueError("REQUIRED_FIELDS not found")


def extract_text(text: str, label: str = "form") -> ApplicationFormExtractor:
    parser = ApplicationFormExtractor()
    parser.feed(text)
    if parser.target_form_depth is not None:
        raise SystemExit(f"{label}: [data-application-form] element was never closed")
    if not parser.fields:
        raise SystemExit(f"{label}: no [data-application-form] element found")
    return parser


def extract(path: Path) -> ApplicationFormExtractor:
    return extract_text(path.read_text(encoding="utf-8"), str(path))


def waitlist_errors(form: ApplicationFormExtractor, properties: dict) -> list:
    """Problems with the waitlist mode of the stay form (the fields left after data-inquiry-only ones are dropped)."""
    shown = [field for field in form.fields if not field["inquiry_only"]]
    names = {field["name"] for field in shown}
    errors = []
    for name in sorted(names - set(properties)):
        errors.append(f"waitlist field '{name}' is not in the Logic App schema")
    for name in sorted(names & WAITLIST_SENSITIVE):
        errors.append(f"waitlist mode shows sensitive field '{name}'; mark it data-inquiry-only")
    for field in shown:
        if field["tag"] == "textarea":
            errors.append(f"waitlist mode has a free-text field '{field['name']}'; mark it data-inquiry-only")
    for name in sorted(WAITLIST_REQUIRED - names):
        errors.append(f"waitlist mode is missing '{name}'")
    return errors


def main() -> int:
    for path in (PROXY_HTML, LOGIC_APP):
        if not path.is_file():
            print(f"error: {path} does not exist; run the build first", file=sys.stderr)
            return 1

    errors = []
    if LEGACY_HTML.exists():
        errors.append("dist/apply.html still exists; the legacy application route must be removed")
    proxy = PROXY_HTML.read_text(encoding="utf-8")
    for marker in ("<link rel=\"canonical\" href=\"https://stay.mtcottages.com/\">", "Find a cottage that feels like home.", "Tell us what would make a cottage feel like yours.", "One small check", "cf-turnstile", "data-property-context", "optionAliases", "data-form-status"):
        if marker not in proxy:
            errors.append(f"stay form is missing canonical experience marker: {marker}")
    if 'action="https://stay.mtcottages.com/api/apply"' not in proxy:
        errors.append("stay form must post to https://stay.mtcottages.com/api/apply")

    form = extract(PROXY_HTML)
    definition = json.loads(LOGIC_APP.read_text(encoding="utf-8"))
    schema = definition["triggers"]["manual"]["inputs"]["schema"]
    properties = schema["properties"]
    form_names = [field["name"] for field in form.fields]
    schema_names = list(properties)
    if set(form_names) != set(schema_names):
        errors.append(f"stay form field names differ from Logic App schema: form={form_names} schema={schema_names}")

    wire_types = {"number": "string", "date": "string", "email": "string", "tel": "string", "text": "string", "checkbox": "string", "hidden": "string", "select": "string", "textarea": "string"}
    for field in form.fields:
        expected_type = properties.get(field["name"], {}).get("type")
        if expected_type and wire_types.get(field["type"], field["type"]) != expected_type:
            errors.append(f"field '{field['name']}' type differs: HTML={field['type']} Logic App={expected_type}")
    form_required = {field["name"] for field in form.fields if field["required"]}
    if form_required != set(schema.get("required", [])):
        errors.append(f"required fields differ: form={sorted(form_required)} schema={sorted(schema.get('required', []))}")
    # A field the server requires but the form leaves optional turns a guest's inquiry into a 400 (#85, #77).
    try:
        server_required = function_required_fields(FUNCTION_APP)
    except (OSError, SyntaxError, ValueError) as error:
        errors.append(f"could not read REQUIRED_FIELDS from {FUNCTION_APP}: {error}")
        server_required = form_required
    if server_required != form_required:
        errors.append(f"required fields differ: form={sorted(form_required)} function_app.py={sorted(server_required)}")
    if form.select_options != EXPECTED_SELECTS:
        errors.append(f"select options differ from the canonical stay contract: {form.select_options}")

    # Every option the form offers must pass the function's server-side check,
    # or a guest who picks it gets a rejected inquiry.
    try:
        server_choices = function_choice_fields(FUNCTION_APP)
    except (OSError, SyntaxError, ValueError) as error:
        errors.append(f"could not read CHOICE_FIELDS from {FUNCTION_APP}: {error}")
        server_choices = {}
    for name, options in form.select_options.items():
        if name not in server_choices:
            errors.append(f"select '{name}' has no CHOICE_FIELDS entry in function_app.py")
            continue
        rejected = [option for option in options if option and option not in server_choices[name]]
        if rejected:
            errors.append(f"select '{name}' offers options the function rejects: {rejected}")
    errors.extend(waitlist_errors(form, properties))

    if errors:
        print("Canonical stay application contract FAILED:\n", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1

    print(f"OK: {len(form.fields)} canonical stay fields and {len(form.select_options)} selects")
    return 0


if __name__ == "__main__":
    sys.exit(main())
