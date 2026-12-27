## Start at a moment

A step is 16 ms, and a match doesn't start at step 0. To go by time, use `seekTime`.

```tsx page.tsx
<ReplayViewer
  src={src}
  defaultStep={2200}
/>
```

![The viewer at 0:29, with Teros in the air over Volkov](https://api.brawltome.app/docs/stills/viewer-air.webp)

## Draw over the match

Each overlay is on or off. Try them in the player above.

```tsx page.tsx
<ReplayViewer
  src={src}
  defaultOverlays={{ hitboxes: true }}
/>
```

![Circles along the swing of an axe](https://api.brawltome.app/docs/stills/hitboxes.webp)

## Show the whole stage

The viewer follows the game's own camera unless you ask for the stage.

```tsx page.tsx
<ReplayViewer
  src={src}
  defaultCamera="stage"
/>
```

![The whole stage, with both players small in the middle](https://api.brawltome.app/docs/stills/camera-stage.webp)

## Mark moments

They show on the track, and N and P jump between them.

```tsx page.tsx
<ReplayViewer
  src={src}
  markers={[
    { id: 'hit', step: 1910, label: 'Axe hit' },
    { id: 'ko', step: 3592, color: '#e66767' },
  ]}
/>
```

![Two marks on the track of the viewer, one of them red](https://api.brawltome.app/docs/stills/markers.webp)

## Add your own buttons

What you put inside the viewer sits under its bar, and over the match in fullscreen. With a ref your code can play, seek and stop.

```tsx page.tsx
const viewer = useRef<ReplayViewerHandle>(null)
const watch = () =>
  viewer.current?.playTo(3591, { from: 3420 })

<ReplayViewer ref={viewer} src={src}>
  <div style={{ padding: 12 }}>
    <button onClick={watch}>Watch the KO</button>
  </div>
</ReplayViewer>
```

![A Watch the KO button under the viewer's bar](https://api.brawltome.app/docs/stills/buttons.webp)

## Use your own colours

Set these on the viewer's `className`, or on anything around it.

```css page.css
.replay {
  --btv-background: #f4f1ea;
  --btv-surface: rgba(244, 241, 234, 0.86);
  --btv-text: #26221c;
  --btv-muted: #766e60;
  --btv-line: #d8d1c2;
  --btv-control: #fffdf8;
  --btv-control-hover: #e9e3d6;
  --btv-accent: #b4481e;
}
```

![The viewer's bar in cream, with an orange track](https://api.brawltome.app/docs/stills/colours.webp)

## Wait for a replay

The viewer says what it waits for and asks your route again by itself, for up to ten minutes.

| Being read | Being drawn | Failed |
| --- | --- | --- |
| ![The line "Reading replay" in the bar, under an empty stage](https://api.brawltome.app/docs/stills/parsing.webp) | ![The map, length and players, over "Drawing the match"](https://api.brawltome.app/docs/stills/drawing.webp) | ![The map, length and players, over "Couldn't draw this match."](https://api.brawltome.app/docs/stills/failed.webp) |

## Use the keyboard

The keys work once the reader has clicked the viewer.

- Play or pause <kbd>Space</kbd>
- One step <kbd>←</kbd><kbd>→</kbd>
- One second <kbd>Shift</kbd><kbd>←</kbd><kbd>→</kbd>
- Five seconds <kbd>J</kbd><kbd>L</kbd>
- Next or previous KO <kbd>N</kbd><kbd>P</kbd>
- Slower or faster <kbd>[</kbd><kbd>]</kbd>
- Start or end <kbd>Home</kbd><kbd>End</kbd>
- Whole stage <kbd>C</kbd>
- Sound on or off <kbd>M</kbd>
- Fullscreen <kbd>F</kbd>
