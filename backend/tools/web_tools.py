import os
import httpx

SEARCH_API_KEY = os.getenv('SEARCH_API_KEY', '')


async def web_search(query: str):
    """联网搜索获取最新信息"""
    if not SEARCH_API_KEY:
        return '联网搜索未启用'

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            # 使用 Tavily API (默认搜索引擎)
            res = await client.post(
                'https://api.tavily.com/search',
                json={'api_key': SEARCH_API_KEY, 'query': query, 'max_results': 5},
            )
            if res.status_code == 200:
                results = res.json().get('results', [])
                lines = []
                for r in results:
                    lines.append(f"- [{r.get('title', '')}]({r.get('url', '')})")
                    lines.append(f"  {r.get('content', '')[:100]}...")
                return '\n'.join(lines) if lines else '未找到相关结果'
            return f'搜索失败: {res.status_code}'
    except Exception as e:
        return f'搜索失败: {str(e)}'
