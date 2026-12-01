# Agent Stack 开发约定

- 本仓库分发单个原生 Pi package。先阅读 `docs/architecture.md` 和 `docs/development.md`。使用根 `package.json` 指定版本的 pnpm。
- 根 manifest 声明默认加载的资源。`pi/` 是 Agent、扩展、skills、prompts 和 evals 的维护源。
- 保留 Pi 原生入口和用户上下文。业务项目的工具依赖、配置、锁文件和 CI 放在业务项目。
- 仅将开发、测试与 npm 分发工具放在 `scripts/` 和开发依赖。凭证、会话、缓存、绝对设备路径留在设备上。
- 修改后运行 `pnpm check`。涉及打包或入口时检查 npm tarball 并用真实 Pi 验证加载。测试使用临时目录，分别报告静态检查和实际运行结果。
- 发布包、版本标签与外部上传需要明确授权。
