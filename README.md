# 不凡灵感收集器 (Inspire Collector)

多智能体灵感收集系统。用户可通过文案、科研、视频、音乐四个领域智能体进行创意脑暴，系统自动保存对话、生成结构化摘要、打标签并建立灵感关联。

## 架构

```
frontend (Next.js 14)  ──proxy──>  backend (FastAPI)  ──LLM──>  DeepSeek API
                                        │
                                    memory/  (文件存储)
```

- **前端**: Next.js 14 (App Router) + Zustand + Tailwind CSS + shadcn/ui (Base UI)
- **后端**: FastAPI + LangChain (AgentExecutor) + SSE 流式输出
- **记忆**: 文件系统（Markdown + JSON Lines），无外部数据库依赖

## 快速开始

### 前置条件

- Node.js >= 18
- Python >= 3.10
- DeepSeek API Key（[官网申请](https://platform.deepseek.com/)）

### 1. 启动后端

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp ../.env.example ../.env.local
# 编辑 .env.local 填入 DEEPSEEK_API_KEY
python main.py
```

后端运行在 `http://localhost:8000`

### 2. 启动前端

```bash
npm install
npm run dev
```

前端运行在 `http://localhost:3000`

### 3. 使用

打开浏览器访问 `http://localhost:3000`，选择一个领域开始创作。

## 配置

| 环境变量 | 必填 | 说明 |
|----------|------|------|
| `DEEPSEEK_API_KEY` | 是 | DeepSeek API 密钥 |
| `DEEPSEEK_BASE_URL` | 否 | API 地址，默认 `https://api.deepseek.com` |
| `SEARCH_API_KEY` | 否 | Tavily 搜索 API 密钥（联网搜索） |

## 项目结构

```
inspire-collector/
├── frontend/              # Next.js 14 前端
│   └── src/
│       ├── app/           # 主页面 + 全局样式
│       ├── components/    # UI 组件
│       │   ├── chat/      # 聊天相关（消息列表、输入框、历史卡片）
│       │   ├── domain/    # 灵感卡片
│       │   ├── layout/    # 侧边栏
│       │   └── ui/        # 基础 UI 组件
│       ├── store/         # Zustand 状态管理
│       ├── lib/           # 工具函数
│       └── types/         # TypeScript 类型定义
├── backend/               # FastAPI 后端
│   ├── main.py            # 入口 + API 路由
│   ├── agents/            # 智能体系统
│   │   ├── agent.py       # AgentManager（函数调用 + 流式输出）
│   │   ├── pipeline.py    # 保存流水线（summarizer→tag-linker→self-review）
│   │   └── prompts/       # 智能体提示词
│   ├── tools/             # 工具注册与权限系统
│   ├── skills/            # 技能系统（灵感裂变、情绪匹配等）
│   └── graph/             # LangGraph 状态图定义
├── memory/                # 记忆文件存储
│   ├── master_usage_log.md
│   ├── correction_log.jsonl
│   └── {category}/        # copywriting / science / video / music
│       ├── con-memory.md  # 结构化灵感摘要
│       └── all-memory.md  # 完整对话记录
├── .env.example           # 环境变量模板
└── package.json
```

## 核心功能

- **4 领域智能体**: 文案、科研、视频、音乐，各有独立系统提示词
- **主智能体路由**: 自动分类用户输入，路由到对应领域
- **SSE 流式输出**: 实时 token 推送到前端
- **记忆系统**: 对话自动保存 → 摘要生成 → 标签提取 → 自监督审计
- **6 项技能**: 灵感裂变、情绪-风格匹配、反向灵感触发、进度跟踪、多媒体素材建议、主题灵感整合
- **历史注入**: 进入领域时可选择加载历史灵感作为参考
- **工具系统**: 12 个工具，带权限控制（记忆读写、搜索、联网等）
- **函数调用**: 多轮 tool calling（最多 10 轮）

## API 端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/chat` | POST | SSE 流式对话 |
| `/api/memory` | GET | 读取/搜索记忆 |
| `/api/save` | POST | 保存会话 |
| `/api/tools` | GET | 列出/调用工具 |
| `/api/skills` | GET | 技能列表与提示词 |

## 技术栈

- **前端**: Next.js 14, React 18, Zustand, Tailwind CSS, shadcn/ui (Base UI)
- **后端**: FastAPI, LangChain, OpenAI SDK (DeepSeek), SSE
- **记忆**: 文件系统 (Markdown, JSON Lines)
