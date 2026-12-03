# Build the Windows installer

## Build machine requirements

- Windows x64
- Node.js and Corepack with pnpm `9.15.5`
- .NET 10 SDK
- Inno Setup 6 (`ISCC.exe`)
- Network access to Node.js official distributions and the EDB PostgreSQL installer URL (the installer is downloaded on the destination computer)

## Build

From `cc1`, run:

```powershell
.\scripts\windows\Build-Installer.ps1
```

The script type-checks and builds the React/Vite frontend and Express backend, publishes the self-contained Windows service host, downloads Node.js `22.17.0` from `nodejs.org` and verifies its SHA-256 against the official checksum file, creates an app icon from the existing company logo, and invokes Inno Setup Compiler.

The output is:

`dist\installer\SmartCP_Setup.exe`

The installer bundles Node.js, the production UI/API, and service host, so the destination machine does not require developer tooling.

## Validation

The build command validates compilation and Inno Setup syntax. Installation, PostgreSQL service behavior, database permissions, browser launch, and uninstall data preservation must also be tested on a clean Windows VM with administrator access before distributing a release. Do not treat script compilation as proof of clean-machine installation.
