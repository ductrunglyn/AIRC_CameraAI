import argostranslate.package

installed = argostranslate.package.get_installed_packages()
for pkg in installed:
    print(f"{pkg.from_code} → {pkg.to_code} | File: {pkg.package_path}")