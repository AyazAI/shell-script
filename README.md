# Shell Script

**Give it a photo of a seashell. It finds the growth rule behind it, then grows the shell again in 3D.**

![A photo of a striped shell zooms into itself without end. Then outlines wriggle over a snail shell photo until one fits, and the shell grows in 3D wearing the photo's colours.](demo.gif)

## Try it

Open the [live page](https://ayazai.github.io/shell-script/), or download `index.html` and open it. It is one file. It needs no server, no account and no internet, and your photo never leaves the page.

1. Add a photo of a coiled shell, or pick one of the eight on the page.
2. Drag from the tip of the swirl to the part of the shell farthest from it. It cuts the shell out. Brush over anything it got wrong.
3. Press **Find the rule**. In testing this took 5 to 20 seconds.

Then you can:

- **Grow it** from almost nothing, and turn it round with a drag.
- **Run the zoom test**: your photo zooms into itself, over and over.
- **Bend the rule.** Turn growth right up and height right down, and a snail opens out into something like one half of a clam.
- **Copy a link** that holds the numbers and colours, not the photo, or **download an STL**. The STL is a closed surface, but nobody has printed one yet, and the turns overlap inside, so your slicer has to be able to merge them.

## The rule

```
distance from the axis = W^t (1 + x)
height                 = W^t (y - T)
```

`t` counts full turns, `(x, y)` runs round the edge of the shell's mouth, and `W` is how much bigger everything gets each turn. This is David Raup's model from the 1960s, with a mouth that can also lean and have a tail.

## How it finds it

There is no neural network. It is geometry and search, in plain JavaScript.

1. **Zoom.** In this model, one more turn is exactly the same as zooming by `W` about the tip, from any camera angle. So the photo, zoomed about its tip by the right amount, should land on itself. The page tries every zoom from 1.1 to 6.7 and keeps the ones that match.
2. **Draw.** With `W` nearly known, it draws thousands of candidate shells and scores each one on its outline, its seams and how the light falls on it. [CMA-ES](https://en.wikipedia.org/wiki/CMA-ES) keeps nudging the best ones.
3. **Paint.** It peels the colours off the photo and wraps them round the 3D shell. A spot that is hidden on one turn can often be read from another turn.

## Is it right?

| Check | Result |
|---|---|
| 24 made-up shells with known numbers, drawn and then found again | `W` within 10% on 23 of 24. Typical error 2% seen from the top, 5% from the side |
| 24 photos it had never seen, mostly live snails crawling about | On the 13 where `W` could be measured by hand, it was within 10% on 7 and within 20% on 10. The other 3 were 30 to 47% off |
| The 8 shells on the page | outlines overlap 92 to 96% |
| 3D files of the same 8 | closed, with no gaps |

The made-up shells come from the same model, so that test is the easy one. The snails are hard on purpose. An empty shell on a plain background does better, but I haven't measured by how much. The hand measurements are rough, a few percent either way.

`node test/made-up.js` and `node test/page.js` run the first and last checks. The page test needs Playwright.

## What it can't do

- **It doesn't name the species.** It has no idea what anything is called.
- **One photo hides things.** From above, the height is mostly a guess. The back is always painted by guessing from the front.
- **Only coiled shells.** Clams, cowries and broken shells don't suit it.
- **Real shells cheat.** Many change their growth rate with age. This finds one number for the whole life.
- **It can miss the mouth.** With tall shells it sometimes gets the seams right but turns the opening the wrong way. The runner-up button shows its next guesses.
- It has only been tested in Chrome, not on a real phone.

## Who got here before

- David Raup described coiled shells with a few numbers in 1966. Many programs draw shells from numbers you choose, such as [Wolfram's Shell Parameter Space](https://demonstrations.wolfram.com/ShellParameterSpace/) and [this R app](https://plannapus.github.io/blog/2021-08-11.html).
- [Larsson, Westram, Bengmark, Lundh and Butlin (2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7061706/) went the other way, from a photo to growth numbers and a 3D model, using 15 landmarks on each shell. Their method is made for real research. This one asks for a single drag, and is made for fun.

## Build

`ESBUILD_FROM=<folder with node_modules>/x.js node build.js` puts everything into `index.html`. It needs [esbuild](https://esbuild.github.io/).

## Credits

Code is MIT. The shell photos are not: they are [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), found through [Open Images](https://storage.googleapis.com/openimages/web/index.html), and resized and cut out here.

- [Cyclophorus linguiferus](https://www.flickr.com/photos/28722516@N02/3855437121) by Richard Parker
- [Heath snail](https://www.flickr.com/photos/verzo/15073405430) by Roberto Verzo
- [Ammonite fossil](https://www.flickr.com/photos/jsjgeology/15053940658) by James St. John
- [Nautilus](https://www.flickr.com/photos/texese/148762849) by Chief Trent
- [Pink and yellow snail](https://www.flickr.com/photos/fontplaydotcom/504462743) by Dennis Hill
- [Brown snail shell](https://www.flickr.com/photos/italintheheart/8018299645) by Jorge Elías
- [Babylonia spirata](https://www.flickr.com/photos/arenamontanus/2766979275) by Anders Sandberg
- [Shell from the Philippines](https://www.flickr.com/photos/verzo/4807907451) by Roberto Verzo

They also appear in the demo video, the GIF and the card. Cutting out the shell follows [GrabCut](https://doi.org/10.1145/1015706.1015720) (Rother, Kolmogorov and Blake, 2004). Fonts are Yeseva One, Albert Sans and STIX Two Text, under the SIL Open Font License.
