/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  // The absolute project folder, so "Used at" links can open your editor.
  env: { RENDERWISE_ROOT: process.cwd() },
};
