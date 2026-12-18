import { createRoot } from 'react-dom/client';
import Dashboard from './src/Dashboard.jsx';
import './src/index.css';

createRoot(document.querySelector('#root')).render(<Dashboard user={{ id: '123', first_name: 'Synthetic', professional_role: 'doctor' }} />);
