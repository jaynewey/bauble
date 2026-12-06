import tailwindcss from "@tailwindcss/vite";
import Icons from "unplugin-icons/vite";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

export default defineConfig({
  base: "/bauble/",
  plugins: [solid(), tailwindcss(), Icons({ compiler: "solid" })],
});
