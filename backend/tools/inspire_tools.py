import json
import random
from pathlib import Path

MEMORY_ROOT = Path(__file__).resolve().parent.parent.parent / 'memory'
DOMAINS = ['copywriting', 'science', 'video', 'music']


def random_inspire(category: str = None):
    """随机返回一条历史灵感摘要，用于反向触发"""
    cats = [category] if category else DOMAINS
    all_entries = []
    for cat in cats:
        path = MEMORY_ROOT / cat / 'con-memory.md'
        if not path.exists():
            continue
        content = path.read_text(encoding='utf-8')
        entries = _parse_entries(content)
        for e in entries:
            if e.get('status') != '已丢弃':
                all_entries.append(e)

    if not all_entries:
        return '暂无历史灵感，请先保存一些灵感吧'

    entry = random.choice(all_entries)
    return {
        'date': entry.get('date', ''),
        'category': entry.get('category', ''),
        'theme': entry.get('theme', ''),
        'coreIdea': entry.get('coreIdea', ''),
        'tags': entry.get('tags', []),
    }


def save_session():
    """由领域智能体在检测到用户结束意图时调用，将控制权交还给主智能体并触发保存流程。
    此工具是一个信号工具，不直接写入文件，而是通过异常将控制权转交给主智能体。"""
    raise SaveSessionSignal()


class SaveSessionSignal(Exception):
    """中断当前领域智能体的循环，将控制权转交给主智能体的信号"""
    pass


class DomainRouteSignal(Exception):
    """主智能体分类路由信号，由前端接管跳转到对应领域智能体"""
    pass


def classify_domain(domain: str):
    """由主智能体在检测到用户意图时调用，路由到对应的领域智能体"""
    valid_domains = ['copywriting', 'science', 'video', 'music']
    if domain not in valid_domains:
        raise ValueError(f'无效的领域: {domain}')
    raise DomainRouteSignal(domain)


def _parse_entries(content: str):
    import re
    entries = []
    blocks = content.split('---')
    for block in blocks:
        block = block.strip()
        if not block:
            continue
        title_match = re.search(r'## \[(\d{4}-\d{2}-\d{2})\]\s+(\w+)\s*-\s*(.+)', block)
        if not title_match:
            continue
        entry = {
            'date': title_match.group(1),
            'category': title_match.group(2),
            'theme': title_match.group(3).strip(),
        }
        core = re.search(r'\*\*核心创意\*\*：(.+)', block)
        entry['coreIdea'] = core.group(1).strip() if core else ''
        tags = re.search(r'<标签：(.+)>', block)
        entry['tags'] = [t.strip() for t in tags.group(1).split('#') if t.strip()] if tags else []
        status = re.search(r'<状态：(.+)>', block)
        entry['status'] = status.group(1).strip() if status else '有效'
        entries.append(entry)
    return entries
