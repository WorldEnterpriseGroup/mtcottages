#!/usr/bin/env python3
"""Test that the GitHub Actions workflow is lean (publish-only).

This test validates that .github/workflows/ci-cd.yml only contains
the publish-pages job and no app checks or E2E tests.
"""

import sys
import unittest
import yaml
from pathlib import Path


class GitHubWorkflowTest(unittest.TestCase):
    """Test cases for GitHub Actions workflow validation."""

    def setUp(self):
        workflow_path = Path(__file__).resolve().parent.parent.parent / ".github" / "workflows" / "ci-cd.yml"
        with open(workflow_path, 'r') as f:
            self.workflow = yaml.safe_load(f)

    def test_workflow_name(self):
        """Workflow should be named 'GitHub Pages publish'."""
        self.assertEqual(self.workflow.get('name'), 'GitHub Pages publish')

    def test_no_pull_request_trigger(self):
        """Workflow should not have pull_request trigger."""
        on_config = self.workflow.get(True, {})
        self.assertNotIn('pull_request', on_config)

    def test_push_trigger_only_gh_pages(self):
        """Push trigger should only be for gh-pages branch."""
        on_config = self.workflow.get(True, {})
        push_config = on_config.get('push', {})
        self.assertEqual(push_config.get('branches'), ['gh-pages'])

    def test_has_workflow_dispatch(self):
        """Workflow should have workflow_dispatch trigger."""
        on_config = self.workflow.get(True, {})
        self.assertIn('workflow_dispatch', on_config)

    def test_only_publish_pages_job(self):
        """Workflow should only have publish-pages job."""
        jobs = self.workflow.get('jobs', {})
        self.assertEqual(list(jobs.keys()), ['publish-pages'])

    def test_publish_pages_job_config(self):
        """publish-pages job should have correct configuration."""
        publish_job = self.workflow['jobs']['publish-pages']

        # Runs on ubuntu-latest
        self.assertEqual(publish_job.get('runs-on'), 'ubuntu-latest')

        # Correct permissions
        permissions = publish_job.get('permissions', {})
        self.assertEqual(permissions.get('contents'), 'read')
        self.assertEqual(permissions.get('pages'), 'write')
        self.assertEqual(permissions.get('id-token'), 'write')

        # Correct environment
        env = publish_job.get('environment', {})
        self.assertEqual(env.get('name'), 'github-pages')

    def test_publish_pages_steps(self):
        """publish-pages job should have all required steps."""
        steps = self.workflow['jobs']['publish-pages']['steps']
        step_names = [step.get('name', '') for step in steps]

        expected_steps = [
            'Check out repository',
            'Set up Node',
            'Build the Astro site',
            'Configure Pages',
            'Upload Astro artifact',
            'Deploy to GitHub Pages'
        ]

        for expected in expected_steps:
            self.assertIn(expected, step_names, f"Missing expected step: '{expected}'")

    def test_build_step_no_checks_or_tests(self):
        """Build step should only run npm ci && npm run build."""
        steps = self.workflow['jobs']['publish-pages']['steps']
        build_step = next((s for s in steps if s.get('name') == 'Build the Astro site'), None)
        self.assertIsNotNone(build_step)

        run_cmd = build_step.get('run', '')
        self.assertNotIn('npm run check', run_cmd, "Build step should not run type-check")
        self.assertNotIn('npm test', run_cmd, "Build step should not run tests")
        self.assertNotIn('playwright', run_cmd.lower(), "Build step should not run Playwright")

    def test_concurrency_config(self):
        """Concurrency should be configured for queued pushes."""
        concurrency = self.workflow.get('concurrency', {})
        self.assertEqual(concurrency.get('group'), 'mtcottages-pages')
        self.assertFalse(concurrency.get('cancel-in-progress'))

    def test_no_forbidden_jobs(self):
        """Workflow should not have static-checks, e2e-local, live-smoke, etc."""
        jobs = self.workflow.get('jobs', {})
        forbidden_jobs = ['static-checks', 'e2e-local', 'live-smoke', 'e2e', 'test', 'check']
        for job_name in jobs:
            for forbidden in forbidden_jobs:
                self.assertNotIn(forbidden, job_name.lower(), f"Forbidden job name: '{job_name}'")


if __name__ == '__main__':
    unittest.main()
