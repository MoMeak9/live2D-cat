# CLAUDE.md

## 推送规则

- 每完成一项改动，并且检查通过后，同时推送当前工作分支和主分支 `master`。
- 推送 `master` 前先 `git fetch origin`，确认能快进（`git merge-base --is-ancestor origin/master HEAD`）。如果 `master` 上有新提交，先把它合并进当前分支，解决冲突、重新检查后再推送。
- 不要强制推送 `master`，也不要改写已经推送过的历史。
- 推送 `master` 会触发 `.github/workflows/build.yml` 打包全部安装包。如果 `package.json` 里的版本号还没有对应的 `v版本号` 标签，还会自动发布 GitHub Release，所以只在确实要发布新版本时才修改版本号。
