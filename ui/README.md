# next-app-kit-ui

The account page's cards and the sign-in form of [next-app-kit](../README.md#the-account-page), as React client components without a style of their own. It is a package of its own because an app may list next-app-kit in `serverExternalPackages`, and a component from an external package renders with another React than Next.js does.

It also holds the page's [display settings](../README.md#display-settings) for client components (`DisplaySettings`, `useDates`, `useDisplaySettings`) and the theme's setter (`setTheme`); the dates are written by `next-app-kit/display`, the one part of the kit it takes more than types from.
