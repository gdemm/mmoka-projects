# 变更记录

- `app/src/main/AndroidManifest.xml`
  - 在 SEND / SEND_MULTIPLE 和 VIEW 的 intent-filter 中加入 xlsx、xls、docx、doc 以及 `application/octet-stream` 的 MIME。
  - 更新分享与打开方式的注释，说明支持 Excel / Word。

- `app/src/main/java/crescentric/freeprint/otg/print/OfficePdf.kt`（新增）
  - 新增 `OfficePdf.kindOf`，按 MIME 或文件名后缀识别 XLSX / DOCX / LEGACY_XLS / LEGACY_DOC。
  - 新增 `xlsxToPdf`：内存读取 zip（单条目 20MB、总计 60MB 上限），解析 workbook、rels、sharedStrings 和工作表单元格，生成带网格、分页、横竖版切换和截断的 A4 PDF。
  - 新增 `docxToPdf`：解析 `word/document.xml` 的段落、文本、制表符、换行和表格，交给 `TextPdf.render` 生成 PDF。
  - 输出沿用 `TextPdf.pdfName` 的命名方式，放在 `cacheDir/shared/<timestamp>/` 下。

- `app/src/main/java/crescentric/freeprint/otg/PrintViewModel.kt`
  - `openFromOutside` 对 XLSX / DOCX 先转换为 PDF；旧版 XLS / DOC 和无法识别的 octet-stream 文件通过 Toast 提示不支持；转换失败提示文件损坏或加密。
  - 增加按文件名后缀判断文本、PDF、图片的辅助方法。
  - 保持原有 `text/*` 与其他文件处理逻辑不变。

- `app/src/main/res/values/strings.xml`
  - 新增 `office_unsupported` 和 `office_failed` 两条英文字符串。

- `app/src/main/res/values-zh-rCN/strings.xml`
  - 新增 `office_unsupported` 和 `office_failed` 两条中文字符串。

- `app/src/main/java/crescentric/freeprint/otg/MainActivity.kt`
  - 更新 `handleIncoming` 注释，说明也接收 Excel / Word 文件。

## 软件内一键更新（整包）

- `app/src/main/java/crescentric/freeprint/otg/Updater.kt`（新增）
  - `UpdateInfo` 保存版本号、版本名、下载地址、MD5、大小和更新说明。
  - `check` 从主源 `https://xibu.mokaa.ccwu.cc/freeprint/v1/latest` 获取 JSON，失败时改用 GitHub raw 备用源；10 秒超时，仅当 `versionCode` 大于已安装版本时返回。
  - `download` 下载到 `cacheDir/update/freeprint-<versionCode>.apk`，先写 `.part` 再改名，校验 MD5，不一致时删除并抛错；已存在且 MD5 正确的文件直接复用。
  - `install` 在 Android 8+ 未授予「安装未知应用」时打开对应设置页并返回 false；否则通过现有 FileProvider 生成 content URI，用 `ACTION_VIEW` 启动安装器。

- `app/src/main/java/crescentric/freeprint/otg/ui/UpdateDialog.kt`（新增）
  - 显示新版本号、更新说明、下载进度和错误信息，提供「更新 / 重试」「以后再说」「忽略此版本」。
  - 下载完成后调用 `Updater.install`；需要授权时提示返回后重试。

- `app/src/main/java/crescentric/freeprint/otg/MainActivity.kt`
  - 启动时后台检查更新，用 SharedPreferences 限制每 12 小时最多一次；有新版且未被忽略时弹出对话框。

- `app/src/main/java/crescentric/freeprint/otg/ui/AboutScreen.kt`
  - 版本号下方新增「检查更新」按钮，手动检查不受 12 小时和忽略限制；无更新或检查失败时用 Toast 提示。

- `app/src/main/res/xml/file_paths.xml`
  - FileProvider 增加 `<cache-path name="update" path="update/" />`。

- `app/src/main/AndroidManifest.xml`
  - 增加 `INTERNET` 和 `REQUEST_INSTALL_PACKAGES` 权限。

- `app/src/main/res/values/strings.xml`、`app/src/main/res/values-zh-rCN/strings.xml`
  - 新增更新相关的英文和中文文案，两边 key 一致。

- `tools/gen_strings.py`
  - 同步新增更新相关文案的英文表项。
