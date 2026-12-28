# Môi trường build app (nguồn: `source moi-truong.sh`). Node 22 chỉ dùng cho app,
# KHÔNG link vào PATH chung: backend/frontend của hệ thống vẫn chạy Node 20.
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
export JAVA_HOME="/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
