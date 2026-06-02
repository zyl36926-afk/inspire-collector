import os
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Optional

MEMORY_ROOT = Path(os.path.join(os.path.dirname(__file__), '..', '..', 'memory')).resolve()

DOMAINS = ['copywriting', 'science', 'video', 'music']
DOMAIN_SET = set(DOMAINS)


def _category_path(category: str) -> Path:
    return MEMORY_ROOT / category


def read_con_memory(category: str) -> str:
    path = _category_path(category) / 'con-memory.md'
    if path.exists():
        return path.read_text(encoding='utf-8')
    return '暂无历史灵感记录。'


def read_all_memory(category: str) -> str:
    path = _category_path(category) / 'all-memory.md'
    if path.exists():
        return path.read_text(encoding='utf-8')
    return '暂无完整对话记录。'


def append_all_memory(category: str, content: str) -> str:
    dir_path = _category_path(category)
    dir_path.mkdir(parents=True, exist_ok=True)
    path = dir_path / 'all-memory.md'
    block = f'\n\n---\n{content}'
    with open(path, 'a', encoding='utf-8') as f:
        f.write(block)
    return '已保存完整对话'


def append_con_memory(category: str, summary: str) -> str:
    dir_path = _category_path(category)
    dir_path.mkdir(parents=True, exist_ok=True)
    path = dir_path / 'con-memory.md'
    block = f'\n\n---\n{summary}'
    with open(path, 'a', encoding='utf-8') as f:
        f.write(block)
    return '已保存灵感摘要'


def search_inspiration(query: str, category: Optional[str] = None):
    results = []
    cats = [category] if category else DOMAINS
    for cat in cats:
        path = _category_path(cat) / 'con-memory.md'
        if not path.exists():
            continue
        content = path.read_text(encoding='utf-8')
        entries = _parse_entries(content)
        for entry in entries:
            if entry.get('status') == '已丢弃':
                continue
            text = f"{entry.get('coreIdea', '')} {' '.join(entry.get('tags', []))}"
            if query.lower() in text.lower():
                results.append(entry)
    return results[:5]


def get_history_list():
    results = []
    seen_ids = set()

    # 1. 从 con-memory.md 读取已完成 pipeline 的结构化条目
    for cat in DOMAINS:
        path = _category_path(cat) / 'con-memory.md'
        if not path.exists():
            continue
        content = path.read_text(encoding='utf-8')
        entries = _parse_entries(content)
        for entry in entries:
            if entry.get('status') != '已丢弃':
                eid = f"{entry['date']} - {entry['theme']}"
                if eid not in seen_ids:
                    seen_ids.add(eid)
                    results.append({
                        'id': eid,
                        'date': entry['date'],
                        'category': entry['category'],
                        'theme': entry['theme'],
                    })

    # 2. 从 master_usage_log.md 读取 pipeline 尚未完成的条目
    log_path = MEMORY_ROOT / 'master_usage_log.md'
    if log_path.exists():
        content = log_path.read_text(encoding='utf-8')
        for line in content.split('\n'):
            line = line.strip()
            if not line:
                continue
            parts = line.split(' | ')
            if len(parts) >= 4:
                category = parts[1].strip()
                theme = parts[2].strip()
                entry_id = parts[3].strip()
                date = entry_id.split(' - ')[0] if ' - ' in entry_id else ''
                if entry_id not in seen_ids and category in DOMAIN_SET:
                    seen_ids.add(entry_id)
                    results.append({
                        'id': entry_id,
                        'date': date,
                        'category': category,
                        'theme': theme,
                    })

    results.sort(key=lambda x: x['date'], reverse=True)
    return results


def append_correction_log(entry: dict) -> str:
    log_path = MEMORY_ROOT / 'correction_log.jsonl'
    MEMORY_ROOT.mkdir(parents=True, exist_ok=True)
    entry['timestamp'] = entry.get('timestamp', datetime.utcnow().isoformat() + 'Z')
    with open(log_path, 'a', encoding='utf-8') as f:
        f.write(json.dumps(entry, ensure_ascii=False) + '\n')
    return '日志已记录'


def append_usage_log(record: str):
    path = MEMORY_ROOT / 'master_usage_log.md'
    MEMORY_ROOT.mkdir(parents=True, exist_ok=True)

    existing = []
    if path.exists():
        existing = path.read_text(encoding='utf-8').split('\n')

    seen = set()
    deduped = []
    current_entry_id = record.split(' | ')[3].strip() if ' | ' in record else None

    for line in existing:
        line = line.strip()
        if not line:
            continue
        parts = line.split(' | ')
        if len(parts) >= 4:
            eid = parts[3].strip()
            if current_entry_id and eid == current_entry_id:
                continue
            if eid not in seen:
                seen.add(eid)
                deduped.append(line)
        else:
            deduped.append(line)

    deduped.append(record)
    deduped = deduped[-20:]

    path.write_text('\n'.join(deduped) + '\n', encoding='utf-8')
    return '日志已记录'


def _parse_entries(content: str):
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

        final = re.search(r'\*\*最终产出核心\*\*：(.+)', block)
        entry['finalOutput'] = final.group(1).strip() if final else ''

        tags = re.search(r'<标签：(.+)>', block)
        entry['tags'] = [t.strip() for t in tags.group(1).split('#') if t.strip()] if tags else []

        status = re.search(r'<状态：(.+)>', block)
        entry['status'] = status.group(1).strip() if status else '有效'

        entries.append(entry)
    return entries
