### ⚠️ Back to motion 14

0.11.0 moved `@gedatou/cadenza-ui` and `@gedatou/cadenza-icons` to `motion` ^15. That was a mistake: `@animate-ui/react`, the animation layer under both packages, declares `motion` ^14 as its peer and has not been released against 15, which changes behaviour it relies on (SVG values written as styles instead of attributes, a new `pathSpacing` default, exiting elements made inert, layout and drag loaded on demand). Installing 0.11.0 reports an unmet peer dependency.

This release goes back to `motion` ^14. If you moved your app's own `motion` to 15 for 0.11.0, move it back to ^14 so the app keeps a single copy.
