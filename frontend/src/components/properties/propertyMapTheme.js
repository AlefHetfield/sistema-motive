// Só o mapa mantém verde e azul com o sentido de sempre: parque e água. O resto acompanha o tema.
const darkMapStyles = [
  { elementType: 'geometry', stylers: [{ color: '#1a2b3a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#121f2a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#b0becb' }] },
  { elementType: 'labels.icon', stylers: [{ saturation: -65 }, { lightness: -10 }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#4b6277' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#1d3142' }] },
  { featureType: 'poi.business', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1c3d34' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#93bba4' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2f465b' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#121f2a' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#c4d0db' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#4c6173' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#203242' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#253c50' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0d2132' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#8da8c1' }] },
];

// Tema claro mais limpo: sem comércios, pontos de referência em cinza e cores suaves,
// para os imóveis serem o que mais aparece no mapa.
const lightMapStyles = [
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ saturation: -100 }, { lightness: 30 }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#808991' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#d3e6da' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#f2f3f4' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#eceeef' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#dbe0e4' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#66747a' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ saturation: -70 }, { lightness: 20 }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#e0e6eb' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#c6ced6' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c3d9e6' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#65819a' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#343f4d' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#757e86' }] },
];

export const propertyMapThemeOptions = theme => ({
  styles: theme === 'dark' ? darkMapStyles : lightMapStyles,
  backgroundColor: theme === 'dark' ? '#121f2a' : '#f2f3f4',
});
