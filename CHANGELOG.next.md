### ⚠️ motion 15

`@gedatou/cadenza-ui` and `@gedatou/cadenza-icons` now depend on `motion` ^15 (was ^14). Their own API is unchanged.

If your app also imports `motion` itself, move it to ^15 in the same change. Left on 14, the package manager installs both majors side by side and the app ships two copies of the animation runtime — measured on a TanStack Start + Vite 8 app: +146 kB of client JavaScript, +52 kB gzipped.

`@gedatou/cadenza-ai` picks up `@streamdown/code` 2 (was 1); its own API is unchanged too.
