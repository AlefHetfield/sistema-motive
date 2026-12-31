import './loading.css';

// A mesma espera em miniatura, para botões; usa a cor do texto em volta.
const LoadingSpinner = ({ size = 24, className = '' }) => (
  <span aria-hidden="true" className={`loading-bars ${className}`} style={{ '--bar': `${size / 4}px` }}>
    {[0, 1, 2].map(index => <span key={index} style={{ '--index': index }} />)}
  </span>
);

export default LoadingSpinner;
