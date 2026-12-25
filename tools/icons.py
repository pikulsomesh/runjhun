from PIL import Image, ImageDraw
for n in (192, 512):
    im = Image.new('RGB', (n * 4, n * 4), '#14171a'); d = ImageDraw.Draw(im); u = n * 4 / 100
    d.rectangle([18*u, 24*u, 82*u, 30*u], fill='#c22c3d')
    for i in range(4):
        d.rounded_rectangle([(18+16.2*i)*u, 30*u, (18+16.2*i+15.2)*u, 78*u], 2*u, fill='#c22c3d' if i == 0 else '#ffffff')
    for i in (0, 1): d.rectangle([(29+16.2*i)*u, 30*u, (39+16.2*i)*u, 58*u], fill='#14171a')
    im.resize((n, n), Image.LANCZOS).save(f'app/icons/icon-{n}.png')
