# Goodnotes - Local Windows installer

This package adds a local Windows NSIS installer to your existing Goodnotes source. It does not configure cloud services, signing certificates, or automatic updates.

## Build on your Windows PC
1. Extract this folder to a normal writable location.
2. Open PowerShell in the extracted `Goodnotes_Local_Installer` folder.
3. Run: `Set-ExecutionPolicy -Scope Process Bypass`
4. Run: `.\BUILD_GOODNOTES_EXE.ps1`
5. When it finishes, open `release` and run `Goodnotes Setup 1.0.0.exe` (the exact filename may include the version).

The installer creates Start-menu and desktop shortcuts. It installs per-user and does not delete app data when uninstalling. Your notebook data is stored in Electron's user-data profile, not inside the installation directory. Do not clear Goodnotes site data or the Chromium profile. Back up your data before reinstalling Windows.

## Important Smart App Control note
This build is unsigned. Since Smart App Control is ON on your PC, Windows may still block it. Building an EXE locally does not bypass Smart App Control. Do not disable Windows protection just to run it. A trusted code-signing certificate may be needed for an installer accepted by Smart App Control.

## Notes
- The build requires internet access once to download Electron Builder's packages and Windows packaging tools.
- This creates an installer on your PC; it does not publish anything to GitHub.
- Keep your original project and this extracted copy until the installer is tested.

## Windows exe (no code-signing certificate)
- On a Windows machine with Node 22: `npm ci` then `npm run dist`. Output in `release/`: `Goodnotes-Setup-<version>.exe` (installer) and `Goodnotes-Portable-<version>.exe` (single file, no install). `npm run dist:portable` builds only the portable one.
- No Windows machine: push the project to a GitHub repository and run the "Build Windows app" workflow (Actions tab); download the exe from the run's artifacts.
- The exe is unsigned. On first launch Windows SmartScreen may show "Windows protected your PC": choose More info, then Run anyway. Icon source: `build/icon.svg` (regenerate `icon.ico`/`icon.png` from it if you change it).
