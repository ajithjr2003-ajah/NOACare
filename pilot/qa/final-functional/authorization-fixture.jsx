import { createRoot } from 'react-dom/client';
import { setCsrfToken } from './src/utils/apiClient.js';
import Dashboard from './src/Dashboard.jsx';
import './src/index.css';

setCsrfToken('synthetic-csrf-fixture');
createRoot(document.querySelector('#root')).render(<Dashboard user={{ id: '123', first_name: 'Synthetic', professional_role: 'doctor' }} />);
