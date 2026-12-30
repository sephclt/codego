PYTHON ?= python3

.PHONY: build
build:
	npm ci --prefix web
	npm run build --prefix web
	go build -o ./codego ./cmd/codego

.PHONY: release
release:
	npm run build --prefix web
	mkdir -p dist
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath $(RELEASE_FLAGS) -o dist/codego-linux-amd64 ./cmd/codego
	CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 go build -trimpath $(RELEASE_FLAGS) -o dist/codego-darwin-arm64 ./cmd/codego
	CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath $(RELEASE_FLAGS) -o dist/codego-windows-amd64.exe ./cmd/codego

.PHONY: beta
beta:
	$(PYTHON) scripts/beta.py
