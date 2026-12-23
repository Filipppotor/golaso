#!/bin/bash
set -e
cd "$(dirname "$0")"; python3 build.py
A=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; O=out; rm -rf $O; mkdir -p $O/cls $O/dex; cp dist/index.html android/assets/
javac -nowarn -source 8 -target 8 -bootclasspath $A -d $O/cls android/src/uz/fil/golaso/*.java
dalvik-exchange --dex --min-sdk-version=21 --output=$O/dex/classes.dex $O/cls
aapt package -f -M android/AndroidManifest.xml -S android/res -A android/assets -I $A -0 arsc -F $O/u.apk
(cd $O/dex && aapt add ../u.apk classes.dex)
zipalign -f -p 4 $O/u.apk $O/a.apk
[ -f golaso.jks ] || keytool -genkeypair -keystore golaso.jks -storepass golaso320 -alias g -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Golaso"
apksigner sign --ks golaso.jks --ks-pass pass:golaso320 --min-sdk-version 21 --out Golaso-1.4.apk $O/a.apk
