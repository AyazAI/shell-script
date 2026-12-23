# Prepares the ready-made shells: resized JPEG, transparent thumbnail, and shells.json with fits and credits.
# python3 tools/photos.py <gallery.json> <folder with originals> <folder with fits> <folder with masks>
import json,sys
from PIL import Image,ImageFilter
gal,orig,fits,masks=sys.argv[1:]
INFO={'candy':('Pink and yellow snail','Dennis Hill','fontplaydotcom/504462743'),'turret':('Shell from the Philippines','Roberto Verzo','verzo/4807907451'),'ram':('Ammonite fossil','James St. John','jsjgeology/15053940658'),'swirl':('Heath snail','Roberto Verzo','verzo/15073405430'),'ember':('Cyclophorus linguiferus','Richard Parker','28722516@N02/3855437121'),'nautilus':('Nautilus','Chief Trent','texese/148762849'),'apple':('Brown snail shell','Jorge Elías','italintheheart/8018299645'),'leopard':('Babylonia spirata','Anders Sandberg','arenamontanus/2766979275')}
ORDER=['ember','swirl','ram','nautilus','candy','apple','leopard','turret'];out=[];G={g['name']:g for g in json.load(open(gal))}
for n in ORDER:
    label,by,u=INFO[n]
    g=G[n];im=Image.open(f"{orig}/{g['id']}.jpg").convert('RGB');im.thumbnail((760,760),Image.LANCZOS);im.save(f'photos/{n}.jpg',quality=82)
    m=Image.frombytes('L',(g['w'],g['h']),open(f'{masks}/{n}.mask','rb').read()).point(lambda v:255 if v else 0).resize(im.size,Image.BICUBIC).filter(ImageFilter.GaussianBlur(1));c=im.copy();c.putalpha(m);c=c.crop(m.getbbox());c.thumbnail((300,260),Image.LANCZOS);c.save(f'photos/{n}-cut.webp',quality=80)
    out.append(dict(name=n,label=label,by=by,url='https://www.flickr.com/photos/'+u,tip=g['tip'],far=g['far'],**json.load(open(f'{fits}/{n}.json'))))
json.dump(out,open('photos/shells.json','w'),indent=1,ensure_ascii=False)
