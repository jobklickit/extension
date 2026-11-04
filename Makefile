# AMO keys (WEB_EXT_API_KEY / _SECRET) come from .envrc (gitignored); direnv loads it, publish sources it anyway.
.PHONY: help build test test-browser publish publish-listed
help:
	@echo "make build           packages to dist/ (chrome, firefox)"
	@echo "make test            node unit tests"
	@echo "make test-browser    Playwright listing + form-fill tests"
	@echo "make publish         bump version, sign Firefox add-on (unlisted)"
	@echo "make publish-listed  same, listed on addons.mozilla.org"

build:
	python3 build.py
test:
	for t in tests/*.test.js; do node "$$t" || exit 1; done
test-browser:
	uv run --with playwright playwright install chromium
	uv run --with playwright python tests/test_listings.py
	uv run --with playwright python tests/test_fill_dom.py
publish:
	. ./.envrc && python3 publish_firefox.py
publish-listed:
	. ./.envrc && python3 publish_firefox.py --listed
