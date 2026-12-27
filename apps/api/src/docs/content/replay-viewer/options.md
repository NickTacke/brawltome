## Source

```tsx
<ReplayViewer
  src="/replays/123" // your route that answers with `getReplay`
  replay={answer} // or that answer, if you have it
  onRetry={getAgain} // with `replay`: Try again on a failed answer
  onError={report} // something failed to load or draw
  onArtStateChange={(state) => {}} // 'loading', 'ready' or 'failed'
  soundLibraryUrl="/sounds" // your folder with the game's sounds, for a match that plays with sound
/>
```

## Playback

```tsx
<ReplayViewer
  defaultStep={1910} // where it starts
  defaultPlaying // play right away
  defaultSpeed={0.5} // from 0.25 to 4
  loop // start again at the end
  onSeek={(step) => {}} // the reader moved to another step
/>
```

## Markers

```tsx
<ReplayViewer
  markers={[{ id: 'ko', step: 3592 }]} // moments on the track
  activeMarker="ko" // the one that stands out
  onMarkerSelect={(id) => {}} // the reader picked one
/>
```

## Clips

```tsx
<ReplayViewer
  onClipChange={(clip) => {}} // the clip being picked in the save menu, to show on a timeline of your own
  replayFile={{ href: '/files/123.replay', fileName: '123.replay' }} // the match's own file, one more row in that menu
  momentLink={(timeMs) => `https://example.com/replays/123?t=${timeMs / 1000}`} // and one that copies a link to the moment shown
/>
```

## Handle

```ts
viewer.current?.play() // start
viewer.current?.pause() // stop
viewer.current?.toggle() // the other of the two
viewer.current?.seek(3592) // go to a step
viewer.current?.seekTime(83_000) // go to a time, here 1:23
viewer.current?.stepBy(-1) // one step back, and pause
viewer.current?.playTo(3591) // play up to a step and stop on it
viewer.current?.getStep() // the step shown
viewer.current?.getCanvas() // the canvas it draws on
viewer.current?.drawStill(canvas, { step: 3591 }) // a picture of a step, on your canvas
viewer.current?.setClip({ fromStep: 3000, toStep: 3625 }) // move the clip being picked
viewer.current?.makeVideo({ clip }) // an mp4 of a clip, or of the whole match without one
```

---

## View

```tsx
<ReplayViewer
  defaultCamera="stage" // the whole stage
  defaultOverlays={{ stun: true }} // what is drawn over the match
  trailSteps={60} // how far back the trail goes
  drawOverlay={(ctx, frame) => {}} // draw something of your own
  overlaySwitch={{ label: 'My lines' }} // a switch for it in the View menu, off at first
  playerColors={{ 1: '#3987e5' }} // a colour per player slot
  aspectRatio={16 / 9} // the shape of the stage
/>
```

## Around it

```tsx
<ReplayViewer
  controls={false} // no bar, play button or click to play
  track={<Timeline />} // your own seek line in the bar, or false for none
  skip={skip} // your own stops for the previous and next buttons, or false for none
  keyboard={false} // no shortcuts
  className="replay" // on the outer element
  style={{ maxWidth: 960 }} // on the outer element
  children={<Notes />} // your content, under the bar
/>
```

## Colours

```css
.replay {
  --btv-background: #0f1012; // behind the stage and the bar
  --btv-surface: rgba(15, 16, 18, 0.78); // panels over the stage
  --btv-text: #e8e9ec; // text and icons
  --btv-muted: #9a9ea8; // the total time, labels, the bar's buttons at rest
  --btv-line: #2a2d33; // borders
  --btv-control: #1d1f24; // the menus over the bar
  --btv-control-hover: #272a30; // buttons under the pointer
  --btv-accent: #e8e9ec; // the played part of the track, what is on in the View menu, and the volume
  --btv-held: rgba(255, 255, 255, 0.18); // a held button
  --btv-focus: #8ab4f8; // the focus outline
  --btv-radius: 6px; // the corners
}
```
