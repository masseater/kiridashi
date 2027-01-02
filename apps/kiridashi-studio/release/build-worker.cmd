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

cargo build --release --locked -p kiridashi-worker --features cuda || exit /b 1

if not exist "%RUNTIME%" mkdir "%RUNTIME%"
copy /y "%VCToolsRedistDir%x64\Microsoft.VC143.CRT\*.dll" "%RUNTIME%" || exit /b 1
copy /y "%VCToolsRedistDir%x64\Microsoft.VC143.OpenMP\*.dll" "%RUNTIME%" || exit /b 1
