#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""兼容老用法的入口：python server.py --port 8000 等价于 python -m xiaoyu_dsh。"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from xiaoyu_dsh.server import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
