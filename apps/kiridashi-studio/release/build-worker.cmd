@echo off
setlocal
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
for /f "usebackq delims=" %%i in (`"%VSWHERE%" -latest -products * -property installationPath`) do set "VS=%%i"
call "%VS%\VC\Auxiliary\Build\vcvarsall.bat" x64 -vcvars_ver=14.44 || exit /b 1

set "CUDA_HOME=%TOOLKIT%\cuda"
set "CUDA_PATH=%TOOLKIT%\cuda"
set "CUDAToolkit_ROOT=%TOOLKIT%\cuda"
set "CUDACXX=%CUDA_HOME%\bin\nvcc.exe"
set "CUDA_COMPUTE_CAP=75"
set "CMAKE_CUDA_ARCHITECTURES=75-real;80"
set "GGML_NATIVE=OFF"
set "PATH=%CUDA_HOME%\bin;%PATH%"
set "LIB=%CUDA_HOME%\lib\x64;%LIB%"
set "ORT_LIB_PATH=%TOOLKIT%\onnxruntime\lib"
set "ORT_PREFER_DYNAMIC_LINK=1"
set "RUSTFLAGS=-L native=%CUDA_HOME%\lib\x64 -C link-arg=/DELAYLOAD:nvcuda.dll -C link-arg=delayimp.lib"
set "CMAKE_GENERATOR=Ninja Multi-Config"
if not defined LIBCLANG_PATH set "LIBCLANG_PATH=%ProgramFiles%\LLVM\bin"

if not exist "%RUNTIME%" mkdir "%RUNTIME%"
for /d %%v in ("%VS%\VC\Redist\MSVC\14.*") do for /d %%d in ("%%v\x64\Microsoft.VC*.CRT" "%%v\x64\Microsoft.VC*.OpenMP") do copy /y "%%d\*.dll" "%RUNTIME%"
for %%f in (msvcp140 vcomp140 vcruntime140 vcruntime140_1) do if not exist "%RUNTIME%\%%f.dll" exit /b 1

mkdir .cache\target\release
for /f "delims=" %%n in ('where node') do copy /y "%%n" .cache\target\release\kiridashi-worker.exe
