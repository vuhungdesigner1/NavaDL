@echo off
chcp 65001 >nul
cd /d %~dp0
echo Day code len GitHub (nhanh main)...
git add -A
git commit -m "Cap nhat NavaDL tu may anh" >nul 2>&1
if errorlevel 1 goto :nocommit
git push origin main
if errorlevel 1 goto :pushfail
echo Da push xong.
pause
exit /b 0
:nocommit
echo Khong co thay doi nao de commit, hoac commit loi.
pause
exit /b 1
:pushfail
echo Push that bai. Kiem tra mang / quyen repo.
pause
exit /b 1
