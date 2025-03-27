import os
import sys

current_dir = os.path.dirname(__file__)
project_root = os.path.abspath(os.path.join(current_dir, "../../../"))
sys.path.append(project_root)

from ssc.modules.storage.main import main

if __name__ == '__main__':
    main()