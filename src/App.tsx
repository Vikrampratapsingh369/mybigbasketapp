import React from 'react';
import './App.css';
import { BrowserRouter , Route } from 'react-router-dom';
import NavBar from "./modules/layout/NabBar"
import Home from "./modules/layout/Home";

import AddProduct from "./modules/products/AddProduct";

import { Routes } from 'react-router-dom';
import ProductAdmin from "./modules/products/ProductAdmin";
import ProductDisplay from "./modules/products/ProductDisplay";
import EditProduct from "./modules/products/EditProduct";

let App:React.FC=() => {
  return (
      <React.Fragment>
          <BrowserRouter>
              <NavBar/>

                  <Routes>
                      <Route path="/" element={<Home />} />
                      <Route path="/products/list" element={<ProductDisplay />} />
                      <Route path="/products/admin" element={<ProductAdmin />} />
                      <Route path="/products/add" element={<AddProduct />} />

                      <Route path="/products/:productId" element={< EditProduct/>} />
                  </Routes>

          </BrowserRouter>
      </React.Fragment>

  );
}

export default App;
