# Phaser Scene Editor

A visual scene editor for Phaser 3 that runs in your browser. You lay out scenes with the mouse, set properties in an inspector, and it writes plain Phaser scene classes you can keep working on in your own code editor.

Menus are on top, the Outline is on the left with Blocks and Files as tabs under it, the scene is in the middle with the tools below it, and the Inspector is on the right. This is an independent project and isn't affiliated with the official Phaser Editor.

## What you need

Node.js 20.19 or newer. There's nothing to install from npm, Phaser itself is already included.

## Getting started

```
git clone https://github.com/x7/Phaser-Editor.git
cd Phaser-Editor
npm start
```

That starts a small local server on port 8090 and opens the projects page in your browser. If it doesn't open by itself, go to http://127.0.0.1:8090/

To use another port, run `node server.js --port 3000`.

## Making a project

Click **New project** and pick a starting point:

* **Empty** gives you one blank scene at whatever size you choose
* **Title screen** has a menu with a Play button that starts a level
* **Platformer** comes with Arcade physics, ledges, coins and a player you move with the arrow keys
* **Point & click** has two rooms joined by doors
* **Mobile menu** is a portrait menu sized for phones
* **Pixel art** is a small 320×180 scene with crisp scaling

Every project is a folder inside `projects/`, next to the editor. Each scene is saved as its own `.scene` file in the project's `scenes` folder, the same way Phaser Editor does it, and the Files panel opens them as tabs. Right click a scene and pick **Duplicate** to copy it, objects, size, background and your own code included, as `LevelCopy`.

The editor keeps an eye on the project folder while it's open. Copy a `.scene` from another project into `scenes`, drop images or atlases into `assets`, or add your own `.js` files anywhere in `export` and they show up within a second or two. Delete them and they disappear. A `.scene` file remembers its size and background, so copying one between projects keeps it the way it was. If a `.scene` can't be read, say after a merge conflict, it's marked in red and the other scenes still open; repair the file and it comes back by itself. Every saved `.scene` also ends with a `meta` block naming the app, its version and the repo, like the one Atlas Packer puts in its atlas files.

Scenes made in the real Phaser Editor can be brought over the same way. Copy the atlases and images the scene uses into `assets` first, then drop its `.scene` file into `scenes`. The editor converts it on the spot (images, sprites, arcade sprites, tile sprites, nine slices, rectangles, ellipses, text and bitmap text, with containers flattened, keeping each scene's key, fill tints, text shadows and backgrounds, bold and italic text, word wrap, letter spacing, fixed text sizes, padding, max lines and resolution, bitmap text tints and alignment, arcade body sizes, offsets, circle bodies, velocity, acceleration, drag, gravity, angular velocity, acceleration and drag, mass, immovable and pushable, scroll factors, blend modes and corner alpha) and keeps the untouched original next to it as `.scene.original`. Right click a converted scene and pick **Reimport from Phaser Editor** to convert that original again, which picks up anything the importer has learned since. It replaces the scene's objects, and Undo brings your version back. Objects the game keeps invisible, like the 0.001 alpha rectangles cpps uses as hit areas, are hidden in the scene view just like hidden objects, but stay in the Outline so you can still select and edit them.

## Using the editor

Pick a tool from the bar under the scene and click or drag:

* **Select** `V` clicks and drags objects, scales them from the corners and rotates them with the knob on top
* **Move** `W` drags objects along red and green axis arrows, and dragging empty space moves the view around
* **Pan** `H` only moves the view
* **Rect** `R`, **Ellipse** `E` and **Text** `T` add shapes and text. A new text opens ready for typing right on the canvas, Enter or a click elsewhere finishes it, Escape puts the old text back, Shift+Enter starts a new line, and double clicking a text later edits it the same way
* **Zone** `Z` adds an invisible click area, handy for doors and buttons
* **Point** `P` adds a spawn point your code can read

Drag the edges of the side panels to resize them, double click an edge to reset it, and press `\` to hide them and give the scene all the room.

Holding Space or the middle mouse button also moves the view with any tool, and the mouse wheel zooms.

Click empty space inside the scene and the Inspector shows the scene itself: its class name, size, background colour and whether the game starts there. The **Key** is the name `this.scene.start()` uses. Leave it empty and it's the class name, or give it its own like Phaser Editor does (`Beach` with the key `BeachScene`). Click an object and it shows that object's position, size, colours, text style, physics body and so on. Drag a field's label left or right to scrub the number. Text has **Line spacing** next to Wrap for extra room between lines, and **Letter spacing** for extra room between letters, which Phaser Editor bitmap text keeps when you import it. Both show in the scene view, thumbnails and the generated code. **Fixed size** gives the text a box of its own, like Phaser Editor's fixed width and height: Align then lines it up inside that box, which is handy for button labels, and anything outside it is cut off. Leave a side at 0 to size it to the text. **Padding** adds room around the text inside its box, **Max lines** cuts it off after that many lines, and **Resolution** renders it sharper, which helps text that's scaled up or seen zoomed in (0 uses the game's default). Images and text have a small **Set origin** grid under Origin that moves the origin to a corner, an edge or the centre while the object stays where it is. **Scroll** in the Transform section is the object's scroll factor: 0 keeps it fixed on screen like a HUD when the camera moves, and values between 0 and 1 make parallax layers. Rectangles and ellipses have a **stroke alpha** next to the stroke width, for see-through outlines. With Arcade physics on, a body has **Body size** and **Body offset** like Phaser Editor's, so the hit box can be smaller than the image or sit somewhere else on it. Leave the size at 0 to use the whole image. Set **Shape** to **Circle** for a round body, like a ball or a coin, that collides by its curve instead of its corners. Its **Radius** works the same way: 0 makes it half as wide as the object. A dynamic body also has **Velocity**, **Acceleration**, **Drag** and **Body gravity**, each with an X and a Y, so it can start moving, speed up, slow down or fall faster or slower than the rest of the world without writing any code. **Spin**, **Spin accel** and **Spin drag** do the same for turning, in degrees per second, so a body can start rotating, spin up or wind down. Tick **Immovable** for a body that other bodies bump into but can't move, like a moving platform, or untick **Can be pushed** for one that stops anything running into it without being shoved itself. **Mass** sets how hard it is to push, so a heavy body slows down whatever runs into it more than a light one does.

The Outline lists everything in the scene. Drag rows to change the order, double click to rename, and use the eye and lock icons to hide or lock objects. Right click an image and pick **Select same texture** to grab every object using that image or atlas frame. Hidden objects disappear from the scene view completely but stay in the Outline.

**Lists** group objects into an array in your code, the way Phaser Editor does. Select some objects, click **New** in the Lists section of the Inspector and name it `coins`, and the scene gets a `this.coins` field holding all of them, which is handy for colliders and loops. Tick or untick a list to add or remove the selection. Click empty space to see every list in the scene, where you can rename, select or delete them, and set each one's scope like an object's: Class or Public make it a field, Local keeps it as a `const` inside `editorCreate`.

Any image can become a **tile sprite**, Phaser Editor's TileSprite: tick **Tile sprite** in the Texture section and the texture repeats to fill its size instead of stretching, which is handy for floors, walls and scrolling backgrounds. The corner handles then change its width and height, and **Tile offset** and **Tile scale** move and resize the pattern inside it.

Tick **Nine slice** instead and the image becomes a **nine slice**, Phaser Editor's NineSlice: it stretches to any size while its corners keep their shape, the usual way to make buttons, panels and dialog boxes from one small image. **Left / right** and **Top / bottom** set how many pixels of each edge stay unstretched. With top and bottom at 0 it's a three slice that only stretches sideways.

Tick **Tint fill** under Tint and the image is painted in the tint colour as a solid shape, Phaser's `setTintFill`, handy for colour swatches and flash effects.

Text can have a **shadow**: tick **Fill**, **Outline** or both next to Shadow in the Text section, then set its offset, blur and colour. Phaser doesn't make the text bigger for its shadow, so a big offset gets cut off at the edges. Tick **Fill** next to **Background** and the text gets a solid colour behind it, covering its padding and fixed size too, which is an easy way to make labels and tags.

Images, tile sprites and text also have **Alpha top** and **Alpha bottom** under Alpha, one value per corner like Phaser Editor's, so an object can fade from one side to the other. A corner you leave alone follows Alpha, and **Reset** puts them all back. Phaser only draws corner alpha with the WebGL renderer, the Canvas renderer uses the plain alpha.

**Blend** under Visibility changes how an object mixes with what's behind it, like Phaser Editor's blend mode: **Add** brightens for glows and light beams, **Multiply** darkens for shadows, **Screen** lightens softly and **Erase** cuts a hole through everything under it. Phaser only draws the other modes with the Canvas renderer, so a scene imported with one of them shows it as canvas only.

While you drag an object it lines up with the edges and centres of the other objects and the scene, and a pink line shows what it lined up with. Hold `Alt` to move freely. Turning on snapping uses the grid instead, and **View > Line up while dragging** turns this off.

Select several objects and the Inspector changes all of them at once: position, size, scale, angle, alpha, colours, text style and physics body, whichever they have in common. A field says **Mixed** when their values differ. Type a value to give it to all of them, or use the arrow keys or drag the letter next to the field to change each one by the same amount.

**Motion** makes an object move without any code: up and down, side to side, grow and shrink, rock, fade, or spin. Set how far it goes, how long that takes, and how long it waits before it starts, so a row of coins doesn't move in step. It shows in the scene view too, and becomes a Phaser tween in the generated code.

**Behaviour** turns an object into the player or an enemy. A player runs and jumps, or walks in every direction, with the arrow keys or WASD, and on a touch screen the game shows buttons for it. An enemy walks back and forth and turns around at walls and ledges, or chases the player once it's close. Arcade physics and a Dynamic body are switched on for you. Give the floor a Static body and everything stands on it. An enemy's buttons in the Inspector add what happens when the player touches it or jumps on it.

Click empty space in the scene and pick the player under **Camera** to have the camera follow it through a scene that's larger than the game. A green outline shows what's on screen at the start. Objects with a Scroll of 0 stay on screen, so that's where a score belongs.

The **Stamp** tool (`B`) paints copies of the selected object, edge to edge, along with its interactions. Hold `Shift` to erase them again. It's the quick way to lay a floor or a row of coins. Four or more copies in a row share one line in the Outline; click the arrow to see each one.

With two or more objects selected, the **Align** buttons line them up with each other. With just one, **Align to scene** snaps it to the scene's edges or centre. With three or more, the **Distribute** buttons under them space the objects out with equal gaps, keeping the outer two where they are.

The **Data** section stores your own values on an object, like `hp` = `3` or `door` = `kitchen`. They're set with `setData` in the generated code, so your game reads them back with `getData('hp')`. Numbers and `true`/`false` stay numbers and booleans, anything else is a string.

Interactions make a game without writing code. Pick a trigger (mouse enters, leaves, presses or clicks, another object touches or lands on it, some time passes, a key is pressed, or the number in a text reaches a goal), then an action (show, hide, toggle, remove, add to a number in a text or set it, move to a spawn point, burst, shake the camera, play a sound, go to another scene, open a scene on top of this one, close this scene, open a link or log a message). Open on top and close are handy for catalogs and popups: the room keeps running underneath, and a close button in the popup scene stops just that scene.

**Only if** limits an interaction to when a number in a text is at least, at most or exactly some value, like a door that needs 5 coins. Tick **Kept in the next scene** on a text and its number carries over to texts with the same name in other scenes, until the action *Forget kept numbers* or a reload.

Copy an object into another scene and its interactions come along. They use the objects with the same names there, like that scene's own player and score. An interaction that needs something the scene doesn't have is left out, and the status bar says so.

## Images and atlases

Click **+** on the Blocks tab, or drop files onto it, to add images to the project. Then drag them into the scene.

Texture atlases work too. Add the atlas `.json` together with its `.png` pages. Phaser 3 multiatlas files and TexturePacker JSON Hash or JSON Array files are all supported. Every frame shows up in Blocks, ready to drag in, and the Inspector lets you switch an image to another atlas or frame.

Frames with numbers at the end, like `run_01`, `run_02` and `run_03`, are an **animation**. Put one of them in the scene, pick `run` under **Animation** in the Inspector, then set its speed and whether it loops. It plays in the scene view too (`A` or the button under the scene stops that), and the game gets a Phaser sprite that's already playing. All of that atlas's animations are created along with it, so your own code can switch with `this.hero.play('heroes:jump')`.

**Drawing**: the + in Blocks opens a small pixel editor. Select a rectangle or ellipse and pick *Draw a picture for it* to replace it, and everything that looks the same, with a drawing; names, interactions, behaviour and physics stay. Long shapes get a square that repeats. Right-click a picture to edit it again, as long as it was drawn here or is at most 64×64.

The + also makes sounds: coins, jumps, hits and a few more, with their pitch and length to change. They're saved as .wav files.

Sounds (mp3, ogg, wav or m4a) go in the same way and are listed under the images. Click one to listen to it. Play it with an interaction, or click empty space in the scene and pick it under **Music** to loop it for as long as the scene is open.

## Your code

Saving (`Ctrl+S`) writes the game into the project's `export` folder. Autosave does the same every 30 seconds, and you can change that in Settings. The first save creates the files and every save after that updates them:

```
projects/mygame/export/
  index.html          loads Phaser, the scenes and main.js
  main.js             the game config
  scenes/Level.js     one Phaser.Scene class per scene
  assets/             your images and atlases
  lib/phaser.min.js
```

You can see these files in the **Code** section of the Files tab. Click one and it opens in a tab next to your scenes, in the same editor VS Code uses: line numbers, bracket colours, a minimap, and autocomplete that knows the whole Phaser API (type `this.add.` and it lists everything you can add). Changes are written to disk as you type, and if you edit the file somewhere else the tab picks that up too. The editor and the Phaser types load from a CDN, so they need an internet connection; without one you get a simpler editor.

Each scene class has two marked areas that belong to you, between `START-USER-CODE` and `END-USER-CODE`, plus a smaller one in the constructor. Anything you write there is kept every time the file is regenerated. Everything else is rewritten from the editor. Objects set to Class or Public scope become fields like `this.player`, and spawn points are available as `this.points.name`. A name Phaser already uses on the scene, like `time`, `sound` or `input`, gets an underscore (`this.time_`) so it doesn't replace the scene's own. A scene named after something the browser already has, like `Image` or `Map`, gets `Scene` on the end of its class (`ImageScene`) for the same reason.

**Play** (`Ctrl+Enter`) saves and runs the current scene right in the editor. Anything the game logs, and any error, shows up under it. `Ctrl+Enter` starts it again and `Esc` takes you back to the scene. **Open in a tab** or `Ctrl+Shift+Enter` plays it in a browser tab, and **Settings > Editing** makes that the default. To put the game online, upload the `export` folder to any static host.

The generated scenes run on both Phaser 3 and Phaser 4. The export comes with Phaser 3.90 in `lib/phaser.min.js`; for Phaser 4, swap that file for a Phaser 4 build or load the scene classes in your own Phaser 4 game. Saving keeps the file you put there; delete it and the next save brings 3.90 back.

Game wide settings such as the game size, scale mode, pixel art, Arcade physics and gravity, and whether the code uses script tags or ES modules are under **Project settings** (the sliders icon in the toolbar).

## Handy shortcuts

* `Ctrl+S` saves and updates the code
* `Ctrl+Enter` plays the current scene
* `Ctrl+K` finds any command
* All three also work while you're typing in a field
* `Ctrl+Z` and `Ctrl+Shift+Z` undo and redo, and the clock next to those buttons goes back to any step
* `Ctrl+D` duplicates
* Arrow keys nudge by 1 pixel, hold Shift for more
* `F` fits the scene in the view, `G` shows the grid, `A` plays or stops animations and `\` hides the side panels
* `?` lists every shortcut

## Settings

The **Settings** tab on the projects page holds your editor preferences: dark or light theme (there's also a quick switch in the top bar), accent colour, text size, the scene background grid, mouse wheel behaviour, autosave and more. They're saved in your browser and apply to every project.

## How the code is laid out

`server.js` is the local server. It stores projects on disk and builds the `export` folder.

`compiler.js` turns a scene into a Phaser scene class, `templates.js` holds the starter projects and `atlases.js` reads texture atlas files.

Everything that runs in the browser lives in `public`: `editor.html` with `js/editor.js` for the editor, `index.html` with `js/home.js` for the projects page, `js/viewport.js` for the scene view, `js/panels.js` for resizing the side panels, and `js/inspector.js`, `js/outline.js` and `js/prefs.js` for the panels and settings.
