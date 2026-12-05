# Velo X v0.15.12（双端自动打包版）

## 一键编译 Windows (.exe) 和 macOS (.dmg) 独立安装包
使用本仓库模板，分发给团队成员时对方**无需安装 Node.js 或任何运行环境**。

### 云端打包步骤（GitHub Actions）
1. 在 GitHub 上将本文件夹内的全部文件覆盖上传至你的私有仓库（确保 `.github/workflows/build.yml` 中 macOS 的 `runs-on` 设为 `macos-15`）。
2. 打开仓库顶部的 **Actions** 标签页 → 左侧点击打包工作流 → 点击右侧 **Run workflow** 按钮。
3. 编译完成后在页面底部的 **Artifacts** 区域即可下载 Windows 与 macOS 安装包。

### macOS 本机快速打包（1～2 分钟出包）
在终端进入本文件夹后运行：
```bash
npm install && npm run dist:mac
```
成品 `.dmg` 位于 `dist/` 目录（如 `Velo-X-0.15.12-Mac-arm64.dmg`）。

### 旧版数据无损迁移
首次打开 Velo X 时，会自动检测并迁移旧版目录中的全部账号配置、配方库、审批规则及已登录 Cookie，无需重新登录。
