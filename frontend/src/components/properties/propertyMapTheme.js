const darkMapStyles = [
  { elementType: 'geometry', stylers: [{ color: '#1d2b36' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#18232e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#b3c2ce' }] },
  { elementType: 'labels.icon', stylers: [{ saturation: -65 }, { lightness: -10 }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#526474' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#22323c' }] },
  { featureType: 'poi.business', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#203a34' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#9bb8a6' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#344653' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#18232e' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#c1ced8' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#59636b' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#263845' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2b3c47' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#122e41' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#86a9c3' }] },
];

// Tema claro mais limpo: sem comércios, pontos de referência em cinza e cores suaves,
// para os imóveis serem o que mais aparece no mapa.
const lightMapStyles = [
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ saturation: -100 }, { lightness: 30 }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#8a96a3' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#d8e9d3' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#eef1f4' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#e8eee5' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#dfe4e9' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#6b7785' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ saturation: -70 }, { lightness: 20 }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#fbf1d6' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#eadbb2' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c6dcec' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#6f8fa8' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#3b4956' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#7b8896' }] },
];

export const propertyMapThemeOptions = theme => ({
  styles: theme === 'dark' ? darkMapStyles : lightMapStyles,
  backgroundColor: theme === 'dark' ? '#18232e' : '#eef1f4',
});
