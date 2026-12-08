@echo off
rem Copyright (C) 2026 DamianPPD
rem SPDX-License-Identifier: GPL-3.0-or-later
rem See LICENSE for the GNU GPL v3 text and BRANDING.md for the GPLv3 section 7(e) notice.
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto python
py -3 "%~dp0archive_manager.py"
goto finish
:python
where python >nul 2>nul
if errorlevel 1 goto missing
python "%~dp0archive_manager.py"
goto finish
:missing
echo Python 3.10+ required for backup manager. The HTML reader works without Python.
echo Python 3.10+ jest potrzebny do kopii. Czytnik HTML dziala bez Pythona.
:finish
pause
