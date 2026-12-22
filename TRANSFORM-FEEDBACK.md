# How prism-currents drives positions with transform feedback

JavaScript never reads the simulation back. It writes the starting data once.
After that, each frame it only sets uniforms and calls `simulation.step()`.
Nothing in `src/` calls `getBufferSubData`, `readPixels` or a fence.

## 1. JavaScript seeds the buffers once

`main.js` builds three `Float32Array`s of `COUNT × 4` and hands them to
`TransformFeedback` as `attributes`:

- `a_position`: xyz and age. Ages start negative and staggered, so prisms
  aren't all born at once.
- `a_velocity`: xyz and lifespan.
- `a_meta`: palette slot and generation.

`a_seed` is a `staticAttribute`. It's uploaded once and never written by the
simulation.

The three arrays are used only for the initial upload, and again for a reset
after context loss. After that the CPU copies are stale.

## 2. `step()` runs the simulation shader once per particle

`simulation.step()` draws `COUNT` points with `simulate.vert.js`, with
rasterisation turned off, so nothing reaches the screen. The empty fragment
shader is there only because a program needs one.

Each vertex invocation is one particle (see `main()` in `simulate.vert.js`):

- **Not born yet** (age < 0): counts down.
- **Birth or rebirth** (just born, or age > life): respawns in a flattish cloud
  around its route's origin. Velocity comes from the curl current, the
  lifespan is new, and it adopts the current palette slot `u_slot`. This is
  how a new scheme flows out of the origins.
- **Alive**: steers the velocity toward `current(p)` and integrates
  `p += vel * dt`. If the particle escapes the container SDF, its life is cut
  short.

The results are written to the `v_position`, `v_velocity` and `v_meta`
varyings. Transform feedback captures them into a second set of buffers.

wtc-gl keeps two buffer sets per attribute and swaps them after each step.
This is the ping-pong: one step reads A and writes B, and the next reads B and
writes A.

## 3. The prisms read the latest buffers directly as instance data

`simulation.attribute("a_position", { instanced: 1 })` returns an external
attribute with a divisor of 1. When the ping-pong swaps, wtc-gl re-points the
`Box` geometry's vertex arrays at whichever buffer holds the newest results.
The same buffer is written as transform-feedback output in one step and read
as an instanced vertex attribute in the next draw, with no copy in between.

In `prism.vert.js`, each `Box` vertex is drawn once per particle:

- `i_position.xyz` places the prism:
  `wp = i_position.xyz + B * (position * dims)`.
- The direction of `i_velocity.xyz` builds the frame `B`, plus a small
  per-prism roll, so each prism points along its flow. Speed stretches it:
  `1.6 + u_stretch * speed * .25`.
- `i_position.w` (age) and `i_velocity.w` (life) drive the grow-in and
  crumble-away scale.
- `i_meta.x` (palette slot) picks the palette row.

## Per frame

```
syncSimUniforms()     // cheap scalars
step(tdt)             // one GPU pass: buffers A → B (skipped while paused)
renderer.render(...)  // instanced boxes read B
```

The only per-frame traffic from CPU to GPU is uniforms, and nothing comes back
from the GPU. That's why it can push 100k particles: the CPU never touches
particle state after setup.

The flip side is that JavaScript can't know where any particle is. Anything
that needs positions on the CPU, such as picking or attaching DOM elements,
would need a readback, ideally an async one with a fence.

## Debugging the buffers

The control panel's **debug** folder can show the buffers on screen. Each
checkbox adds a tile in the top-left corner.

- **Simulation buffers** (`position`, `age / life`, `velocity`, `meta`,
  `seed`): a points pass draws the transform-feedback output, one particle per
  texel (texel `i` is particle `i`, laid out in rows from the bottom left),
  into a float render target. It reads the same external attributes the
  prisms read, so it's still all on the GPU. Particles past the current
  `count` are dimmed.
  - `position`: xyz over the volume's bounds, mapped to rgb. Particles not
    yet born are grey.
  - `age / life`: age over life, from black to white. Unborn particles are
    blue, and those past their life are red.
  - `velocity`: direction in rgb, brightness by speed.
  - `meta`: palette slot in red and blue. Green bands show the generation
    (rebirth count).
  - `seed`: the static `a_seed` (route, ribbon position, size).
- **Render targets** (`scene colour`, `depth`, `normals`, `composite`):
  - `scene colour`: the lit colour.
  - `depth`: the scene target's alpha (linear view depth), shaded against the
    fog distance.
  - `normals`: the view-space normals.
  - `composite`: the input to the depth-of-field pass. It's only drawn while
    depth of field is on.
