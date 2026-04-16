import React, { useState } from 'react';
import { useNavigate } from "react-router-dom"; // Updated from useHistory
import { useDispatch } from "react-redux";
import { Product } from "./models/Product";
import * as productActions from '../../redux/products/product.actions';

interface IProps {}

let AddProduct: React.FC<IProps> = () => {
    const navigate = useNavigate(); // v6 syntax
    const dispatch = useDispatch();

    // Initialize state directly with the Product type
    const [product, setProduct] = useState<Product>({
        name: '',
        image: '',
        price: 0,
        qty: 0,
        info: ''
    });

    // Handle Input Changes
    const onChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value, type } = event.target;

        setProduct({
            ...product,
            // Logic to convert string input to number for price and qty
            [name]: type === 'number' ? Number(value) : value
        });
    };

    // Handle Form Submission
    const submitCreateProduct = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        // Ensure price and qty are numbers before sending to Redux
        const finalProduct = {
            ...product,
            price: Number(product.price),
            qty: Number(product.qty)
        };

        // Dispatch action
        dispatch(productActions.createProduct(finalProduct, navigate));
    };

    return (
        <React.Fragment>
            <section className="mt-3">
                <div className="container">
                    <div className="row">
                        <div className="col">
                            <p className="h3 text-success">Add Product</p>
                            <p className="lead">Create a new product entry for the catalog.</p>
                        </div>
                    </div>
                </div>
            </section>

            <section className="mt-3">
                <div className="container">
                    <div className="row">
                        <div className="col-md-5">
                            <div className="card shadow-lg">
                                <div className="card-header bg-success text-white">
                                    <p className="h4 mb-0"> <i className="fa fa-plus-circle"/> Create Product</p>
                                </div>
                                <div className="card-body bg-light">
                                    <form onSubmit={submitCreateProduct}>
                                        <div className="mb-3">
                                            <input
                                                required
                                                name='name'
                                                value={product.name}
                                                onChange={onChange}
                                                type='text' className="form-control" placeholder='Product Name'/>
                                        </div>
                                        <div className="mb-3">
                                            <input
                                                required
                                                name='image'
                                                value={product.image}
                                                onChange={onChange}
                                                type='text' className="form-control" placeholder='Image URL'/>
                                        </div>
                                        <div className="mb-3">
                                            <input
                                                required
                                                name='price'
                                                value={product.price}
                                                onChange={onChange}
                                                type='number' className="form-control" placeholder='Price'/>
                                        </div>
                                        <div className="mb-3">
                                            <input
                                                required
                                                name='qty'
                                                value={product.qty}
                                                onChange={onChange}
                                                type='number' className="form-control" placeholder='Quantity'/>
                                        </div>
                                        <div className="mb-3">
                                            <textarea
                                                required
                                                name='info'
                                                value={product.info}
                                                onChange={onChange}
                                                rows={4} className="form-control" placeholder='Product Description'/>
                                        </div>
                                        <div className="d-grid">
                                            <input type='submit' className="btn btn-success" value='Create Product'/>
                                        </div>
                                    </form>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </React.Fragment>
    );
};

export default AddProduct;