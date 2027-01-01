import React from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import '#/styles/global.css';
import '#/styles/layout.css';
import '#/styles/cards.css';
import '#/styles/toolPage.css';
import '#/styles/motion.css';
import '#/i18n/index.ts';
import { router } from '#/app/router.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

createRoot(root).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
