const darkMapStyles = [
  { elementType: 'geometry', stylers: [{ color: '#1a2e2a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#12211e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#adc2ba' }] },
  { elementType: 'labels.icon', stylers: [{ saturation: -65 }, { lightness: -10 }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#4c665e' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#1d342f' }] },
  { featureType: 'poi.business', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1c3d31' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#93bba4' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2f4a43' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#12211e' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#c2d3cc' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#4d645c' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#20352f' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#25403a' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#102c34' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#86acb4' }] },
];

// Tema claro mais limpo: sem comércios, pontos de referência em cinza e cores suaves,
// para os imóveis serem o que mais aparece no mapa.
const lightMapStyles = [
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ saturation: -100 }, { lightness: 30 }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#7d8b8a' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#d3e6da' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#eff2f1' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#e6ede9' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#dae1df' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#66747a' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ saturation: -70 }, { lightness: 20 }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#dfe7e4' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#c4d0cc' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c5dbe0' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5f8590' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#343f4d' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#728080' }] },
];

export const propertyMapThemeOptions = theme => ({
  styles: theme === 'dark' ? darkMapStyles : lightMapStyles,
  backgroundColor: theme === 'dark' ? '#12211e' : '#eff2f1',
});
