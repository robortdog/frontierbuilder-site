| Tool | ro / destr hint | Normal | Bad input | Edge case | Max output (~tokens) |
|---|---|---|---|---|---|
| browser_close | - / destr | ok, 398 ms | ok, 326 ms | ok, 769 ms | 113 |
| browser_resize | - / destr | ok, 13 ms | isError, 3 ms | ok, 10 ms | 53 |
| browser_console_messages | ro / - | ok, 7 ms | isError, 3 ms | ok, 5 ms | 107 |
| browser_handle_dialog | - / destr | ok, 522 ms | isError, 4 ms | ok, 507 ms | 50 |
| browser_emulate_media | - / destr | ok, 6 ms | isError, 3 ms | ok, 5 ms | 57 |
| browser_evaluate | - / destr | ok, 523 ms | isError, 9 ms | ok, 521 ms | 50045 |
| browser_file_upload | - / destr | ok, 526 ms | isError, 5 ms | isError, 2 ms | 180 |
| browser_drop | - / destr | ok, 826 ms | isError, 3 ms | isError, 13 ms | 141 |
| browser_find | ro / - | ok, 9 ms | isError, 3 ms | isError, 5 ms | 93 |
| browser_fill_form | - / destr | ok, 297 ms | isError, 4 ms | ok, 4 ms | 67 |
| browser_press_key | - / destr | ok, 7 ms | isError, 3 ms | ok, 9 ms | 43 |
| browser_type | - / destr | ok, 31 ms | isError, 2 ms | ok, 578 ms | 1349 |
| browser_navigate | - / destr | ok, 801 ms | isError, 624 ms | isError, 724 ms | 115 |
| browser_navigate_back | - / destr | ok, 47 ms | ok, 45 ms | ok, 36 ms | 107 |
| browser_network_requests | ro / - | ok, 4 ms | isError, 2 ms | ok, 5 ms | 54 |
| browser_network_request | ro / - | ok, 4 ms | isError, 2 ms | isError, 4 ms | 209 |
| browser_run_code_unsafe | - / destr | ok, 519 ms | isError, 4 ms | ok, 508 ms | 144 |
| browser_take_screenshot | ro / - | ok, 519 ms | isError, 3 ms | isError, 3 ms | 6185 |
| browser_snapshot | ro / - | ok, 10 ms | isError, 2 ms | isError, 7 ms | 280 |
| browser_click | - / destr | ok, 778 ms | isError, 5 ms | ok, 840 ms | 159 |
| browser_drag | - / destr | ok, 1009 ms | isError, 3 ms | ok, 987 ms | 131 |
| browser_hover | - / destr | ok, 288 ms | isError, 2 ms | isError, 5011 ms | 251 |
| browser_select_option | - / destr | ok, 30 ms | isError, 5021 ms | ok, 25 ms | 261 |
| browser_tabs | - / destr | ok, 4 ms | isError, 1 ms | isError, 1 ms | 58 |
| browser_wait_for | ro / - | ok, 838 ms | isError, 2 ms | ok, 30011 ms | 137 |
