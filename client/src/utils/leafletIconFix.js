/**
 * leafletIconFix.js
 *
 * IMPORTANT: React Leaflet has a known issue where default marker icons
 * fail to load because Webpack/Vite processes the image imports differently
 * than plain HTML. This file fixes the default icon paths so markers
 * display correctly.
 *
 * This is imported once in main.jsx or App.jsx.
 */
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

// Delete the default prototype reference to force Leaflet to use our explicit paths
delete L.Icon.Default.prototype._getIconUrl

L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
})
