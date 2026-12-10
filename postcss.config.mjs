/**
 * PostCSS is a pass-through here: Tailwind CSS v4 is compiled by the
 * `@tailwindcss/vite` plugin, so no PostCSS plugins are required.
 * This file also prevents PostCSS from discovering stray config files
 * in parent directories outside the project.
 */
export default {
  plugins: {},
};
