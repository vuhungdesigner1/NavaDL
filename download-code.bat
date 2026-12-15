@echo off
chcp 65001 >nul
cd /d %~dp0
echo ============================================
echo DONG BO CODE MOI NHAT TU GITHUB
echo Repo: vuhungdesigner1/NavaDL - nhanh main
echo Thu muc nay: D:\CongViec\AFF\Tool\NavaDL
echo ============================================
echo.
git --version >nul 2>&1
if errorlevel 1 goto :nogit
if exist .git goto :pull
echo Thu muc nay chua phai ban sao repo (do anh tai file ZIP ve).
echo Dang bien thu muc nay thanh ban sao repo...
git init
git remote add origin https://github.com/vuhungdesigner1/NavaDL.git
git fetch origin main
git checkout -b main origin/main
if errorlevel 1 goto :fallback
goto :donecreate
:fallback
git checkout main
git reset --hard origin/main
:donecreate
echo.
echo Da gan repo xong. Lan sau chi can bam file nay la no tu pull.
pause
exit /b 0
:pull
echo Dang lay code moi nhat...
git pull origin main
if errorlevel 1 goto :pullfail
echo.
echo Da dong bo xong. Code moi nhat da ve may anh.
type VERSION
pause
exit /b 0
:nogit
echo Khong tim thay git tren may.
echo Anh cai Git tai https://git-scm.com/downloads
echo Sau do chay lai file nay.
pause
exit /b 1
:pullfail
echo.
echo Pull that bai. Co the anh co file sua chua commit, hoac mat mang.
pause
exit /b 1
