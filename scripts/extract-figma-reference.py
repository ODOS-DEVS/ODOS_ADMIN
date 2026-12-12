"""Reconstruct Figma frames from the cached get_metadata XML dump.

The Figma MCP is rate-limited on this plan, so the cached dump is the only
design source available. Text layers are named with their content, and every
node carries x/y/width/height, which together is enough to recover each
screen's layout faithfully.
"""
import json, re, html, sys, os

SRC = "/Users/paul/.claude/projects/-Users-paul-Desktop-DeV-odos-workspace-odos-mobile-expo/97b7dbec-5adb-4046-a190-2956fce6947a/tool-results/mcp-claude_ai_Figma-get_metadata-1797107378065.txt"
OUT = "/Users/paul/Desktop/DeV/odos-workspace/ODOS_ADMIN/design/figma-reference"

NODE = re.compile(r'<(\w+) id="([^"]+)" name="([^"]*)"'
                  r'(?: x="(-?[\d.]+)")?(?: y="(-?[\d.]+)")?'
                  r'(?: width="([\d.]+)")?(?: height="([\d.]+)")?')

lines = "".join(x.get("text", "") for x in json.load(open(SRC))).split("\n")

def parse(l):
    m = NODE.search(l)
    if not m: return None
    t, i, n, x, y, w, h = m.groups()
    return dict(t=t, id=i, name=html.unescape(n), indent=len(l) - len(l.lstrip()),
                x=float(x or 0), y=float(y or 0),
                w=float(w or 0), h=float(h or 0),
                selfclose=l.rstrip().endswith("/>"))

NODES = [p for p in (parse(l) for l in lines) if p]
BY_ID = {n["id"]: i for i, n in enumerate(NODES)}

def subtree(nid):
    i = BY_ID[nid]; base = NODES[i]["indent"]
    out = [NODES[i]]
    for n in NODES[i + 1:]:
        if n["indent"] <= base: break
        out.append(n)
    return out

def render(nid, maxdepth=99, skip=("Admin nav", "Sidebar")):
    st = subtree(nid); base = st[0]["indent"]
    buf, skipping = [], None
    for n in st:
        d = (n["indent"] - base) // 2
        if skipping is not None:
            if d > skipping: continue
            skipping = None
        if n["name"] in skip and d > 0:
            buf.append("  " * d + f'[{n["name"]} — see _shell.txt]'); skipping = d; continue
        if d > maxdepth: continue
        geo = f'{n["w"]:.0f}x{n["h"]:.0f}' if n["w"] or n["h"] else ""
        pos = f'@{n["x"]:.0f},{n["y"]:.0f}'
        if n["t"] == "text":
            buf.append("  " * d + f'"{n["name"]}"  ·{geo} {pos}')
        else:
            buf.append("  " * d + f'[{n["t"]}: {n["name"]}]  ·{geo} {pos}')
    return "\n".join(buf)

SCREENS = {
 "00-read-me-first":"140:4717","01-sign-in":"124:3154","02-dashboard":"125:2677",
 "03-review-queue-products":"126:2755","04-orders":"127:2833","05-order-detail":"127:3189",
 "06-vendor-application":"130:2989","07-payouts":"130:3227","08-support-inbox":"131:3145",
 "09-delivery":"131:3310","10-analytics":"135:3357","11-audit-log":"135:3818",
 "12-settings-general":"135:4040","13-admins-roles":"136:3612","14-products":"136:3914",
 "15-stores":"136:4213","16-categories-markets":"137:3867","17-customers":"137:4146",
 "18-vendors":"137:4405","19-finance":"138:4122","20-refunds":"138:4370",
 "21-vouchers-campaigns":"138:4557","22-flash-sales":"139:4377","23-negotiations":"139:4631",
 "24-reviews":"139:4830","25-notifications":"139:5003",
 "_shell":"134:5194","_components":"124:3152",
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name, nid in SCREENS.items():
        if nid not in BY_ID:
            print(f"!! missing {name} {nid}"); continue
        body = render(nid)
        open(f"{OUT}/{name}.txt", "w").write(body + "\n")
        print(f"{name:28} {len(subtree(nid)):>5} nodes")
