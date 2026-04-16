import React, { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom'; // 1. Added useNavigate
import * as productActions from '../../redux/products/product.actions';
import * as productReducer from '../../redux/products/product.reducer';
import { useSelector, useDispatch } from "react-redux";

interface URLParams {
    productId: string;
}

interface IProps {}

interface IState {
    productKey: productReducer.ProductState;
}

let EditProduct: React.FC<IProps> = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate(); // 2. Use navigate instead of history

    // 3. Cast useParams result to URLParams to ensure productId is treated as a string
    const { productId } = useParams() as unknown as URLParams;

    // get the product information from the REDUX store
    const productState: productReducer.ProductState = useSelector((store: IState) => {
        return store.productKey;
    });

    const { selectedProduct, loading, errorMessage } = productState;

    useEffect(() => {
        // 4. Guard clause: Only dispatch if productId exists
        if (productId) {
            dispatch(productActions.getProduct(productId));
        }
    }, [productId, dispatch]);

    const updateInputFields = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        dispatch(productActions.updateInputFields(event.target.name, event.target.value));
    };

    const submitUpdateProduct = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        // 5. Pass navigate instead of history (React Router v6+)
        if (productId && selectedProduct) {
            dispatch(productActions.updateProduct(selectedProduct, productId, navigate));
        }
    };

    return (
        <React.Fragment>
            <section className="mt-3">
                <div className="container">
                    <div className="row">
                        <div className="col">
                            <p className="h3 text-success">Edit Product</p>
                            <p>Update the details of your product below.</p>
                        </div>
                    </div>
                </div>
            </section>

            <section className="mt-3">
                <div className="container">
                    <div className="row">
                        <div className="col-md-4">
                            {/* 6. Optional: Show loading state or handle empty selectedProduct */}
                            {loading ? <p>Loading...</p> : (
                                <div className="card">
                                    <div className="card-header bg-success text-white">
                                        <p className="h4"> <i className="fa fa-edit" /> Edit Product</p>
                                    </div>
                                    <div className="card-body bg-light-green">
                                        <form onSubmit={submitUpdateProduct}>
                                            <div className="mb-2">
                                                <input
                                                    name={'name'}
                                                    value={selectedProduct?.name || ''}
                                                    onChange={updateInputFields}
                                                    type='text' className="form-control" placeholder='Name' />
                                            </div>
                                            <div className="mb-2">
                                                <input
                                                    name={'image'}
                                                    value={selectedProduct?.image || ''}
                                                    onChange={updateInputFields}
                                                    type='text' className="form-control" placeholder='Image' />
                                                <img src={selectedProduct?.image} alt={''} width={30} height={30} />
                                            </div>
                                            <div className="mb-2">
                                                <input
                                                    name={'price'}
                                                    value={selectedProduct?.price || ''}
                                                    onChange={updateInputFields}
                                                    type='text' className="form-control" placeholder='Price' />
                                            </div>
                                            <div className="mb-2">
                                                <input
                                                    name={'qty'}
                                                    value={selectedProduct?.qty || ''}
                                                    onChange={updateInputFields}
                                                    type='text' className="form-control" placeholder='Qty' />
                                            </div>
                                            <div className="mb-2">
                                                <textarea
                                                    name={'info'}
                                                    value={selectedProduct?.info || ''}
                                                    onChange={updateInputFields}
                                                    rows={4} className="form-control" placeholder='Information' />
                                            </div>
                                            <div className="mb-2">
                                                <input type='submit' className="btn btn-sm btn-success" value='Update' />
                                            </div>
                                        </form>
                                    </div>
                                </div>
                            )}
                            {errorMessage && <p className="text-danger">{errorMessage}</p>}
                        </div>
                    </div>
                </div>
            </section>
        </React.Fragment>
    );
};

export default EditProduct;