"""Render the reusable RTL specs table to a self-contained editable HTML (stdlib only)."""
from pathlib import Path
import argparse,base64,json
ROOT=Path(__file__).resolve().parent.parent

def build(config, output):
    if not isinstance(config.get('rows'),list) or not config['rows']:
        raise ValueError('rows must be a nonempty list of label/value objects')
    for row in config['rows']:
        if not all(isinstance(row.get(k),str) for k in ('label','value')):
            raise ValueError('each row must provide string label and value')
    if not config.get('storageKey'):
        import hashlib
        config['storageKey']='spec-table-'+hashlib.sha256(str(output.resolve()).encode()).hexdigest()[:16]
    fonts=''.join('@font-face{font-family:Almarai;src:url(data:font/ttf;base64,'+base64.b64encode((ROOT/'assets/fonts'/name).read_bytes()).decode()+') format("truetype");font-weight:'+str(weight)+';font-style:normal;font-display:block}' for name,weight in [('Almarai-Regular.ttf',400),('Almarai-Bold.ttf',700)])
    html=(ROOT/'assets/templates/spec-table.html').read_text()
    # One pass: replacement text cannot accidentally be treated as another template token.
    import re
    tokens={'__EMBEDDED_FONTS__':fonts,'__INITIAL_CONFIG__':json.dumps(config,ensure_ascii=False).replace('<','\\u003c')}
    html=re.sub(r'__EMBEDDED_FONTS__|__INITIAL_CONFIG__',lambda m:tokens[m.group()],html)
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(html)
    return output
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input',type=Path,help='JSON with title, palette, rows [{label,value}], optional review')
    parser.add_argument('--out',required=True,type=Path)
    args=parser.parse_args()
    print(build(json.loads(args.input.read_text()),args.out))
