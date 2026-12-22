## [2026-10-19 20:30] 修复菊展独立示例空白页面

- **需求/问题描述**：
  > 修复 `character0/261019/liDemo copy.html`。

- **实际实现的功能与改动**：
  - 复用同目录课程页案例，补回热门品种、观赏建议和品种档案。
  - 将正文放入现有菊展样式容器，移除会产生重复标记的幻灯片列表样式。
  - 新增 Python 标准库回归测试；修改前因缺少列表条目失败，修改后 1 项测试通过。
  - `git diff --check` 通过。ego-browser 首次设置未完成，未执行浏览器运行和视觉验证。

- **涉及文件**：
  - `character0/261019/liDemo copy.html`
  - `tests/test_li_demo.py`
  - `memory/agents.md`、`memory/plan.md`、`memory/progress.md`、`memory/verify.md`、`memory/gotchas.md`
  - `docs/CHANGELOG.md`

- **Git 提交**：`7a7c58b fix: restore chrysanthemum list demo content`；已普通推送至 `origin/main`。

---

## [2026-11-03 21:29] 完成墨荷详情页与往返跳转

- **需求/问题描述**：
  > 参照截图完成墨荷详情页，让菊展热门品种“墨荷”进入详情页，并让详情页两处返回链接回到菊展首页。

- **实际实现的功能与改动**：
  - `MH/index.html` 保留为菊展首页，热门品种“墨荷”链接到父目录详情页。
  - 父目录 `index.html` 按截图设置米黄色背景、居中标题和图片，补齐品种档案、品种简介、观赏提示和两处返回链接。
  - 使用指定 Unsplash 图片，提供替代文本与图片宽度适配；未引入依赖或 JavaScript。
  - 新增 3 项专项测试，修改前因缺少链接与详情内容失败，修改后全部 4 项测试通过；`git diff --check` 通过。
  - ego-browser 实际点击首页入口及两处返回链接均成功，图片加载为 600×400，桌面视口无横向溢出。未执行窄屏及截图比对。
  - 沙箱禁止启动本地 HTTP 监听，已通过本地文件路径完成浏览器行为验证。

- **涉及文件**：
  - `assignments/261103/index.html`
  - `assignments/261103/MH/index.html`
  - `tests/test_mohe_navigation.py`
  - `memory/agents.md`、`memory/plan.md`、`memory/progress.md`、`memory/verify.md`
  - `docs/CHANGELOG.md`

- **Git 提交**：`209f6f1 feat: add Mohe detail page and navigation`；已普通推送至 `origin/main`。

---

## [2026-11-03 21:32] 删除菊展首页顶部教学文字

- **需求/问题描述**：
  > 删除截图中菊展页面白底黑字部分。

- **实际实现的功能与改动**：
  - 删除菊展首页顶部“综合案例 · 开封菊展品种简介”及下方教学说明。
  - 检查删除后的 HTML，现有 4 项测试及 `git diff --check` 通过；未新增截图或进行浏览器验证。

- **涉及文件**：
  - `assignments/261103/MH/index.html`（删除 2 行）
  - `memory/plan.md`、`memory/progress.md`、`memory/verify.md`、`memory/gotchas.md`
  - `docs/CHANGELOG.md`

- **Git 提交**：`28c4e68 fix: remove lesson text from exhibition homepage`；已普通推送至 `origin/main`。

---

## [2026-12-14 20:35] 完成登录与注册页面作业

- **需求/问题描述**：
  > 参照课堂截图完成登录与注册页面，保留已写好的部分，修正错误。

- **实际实现的功能与改动**：
  - 修正登录表单居中、样式选择器、记住我标签与忘记密码按钮类型。
  - 保留注册表格与浮动布局，补齐姓名、手机号、性别、出生日期、验证码和立即登录链接。两页均为静态演示，阻止表单提交。
  - 新增 3 项测试，修改前均失败，修改后均通过。全套 7 项中 4 项通过，另 3 项为未改动的墨荷页面与导航测试失败。
  - ego-browser 验证两页往返、控件操作和三张图片加载，差异检查通过。未截图。

- **涉及文件**：
  - `assignments/261214/index.html`、`assignments/261214/register.html`
  - `tests/test_login_register.py`
  - `memory/plan.md`、`memory/progress.md`、`memory/verify.md`、`docs/CHANGELOG.md`

- **Git 提交**：登录页已包含在 `6bfe4fd add:261214`，注册页与测试为 `4ae3f4f feat: complete registration form and test login navigation`。
- **推送记录**：2026-12-14 20:36 经用户确认，将 `4ae3f4f` 和 `df8ac8e docs: record registration assignment commit` 普通推送到 `origin/main`，核对本地与远端跟踪分支均为 `df8ac8e`。

---

## [2026-12-22 23:19] 深空来信作者铭牌

- **需求/问题描述**：
  > 在「作者与分工」中加入航天任务人员铭牌和 OyamaMeek 的 GitHub 主页。

- **实际实现的功能与改动**：
  - 将姓名、职责、学号和专业班级放在分工表上方，使用本地 GitHub 头像、蓝金双色环和网格背景，窄屏时链接单独占一行。
  - 新增测试在修改前确认缺少铭牌。修改后 5 项 Chrome 测试通过，覆盖 14 页离线资源、页头、窄屏布局、关于本站结构与铭牌。铭牌在 320、375、768、1440 像素宽度下均无横向溢出。主页返回 HTTP 200，Node.js 语法检查通过。未截图。

- **涉及文件**：
  - `assignments/261221/about.html`、`assignments/261221/css/style.css`、`assignments/261221/images/oyamameek.jpg`
  - `assignments/261221/tests/site.test.mjs`
  - `memory/agents.md`、`memory/plan.md`、`memory/progress.md`、`memory/verify.md`、`docs/CHANGELOG.md`

- **Git 提交**：`5fcb88c feat: add mission operator badge to the about page`，已推送至 `origin/main`。

---
