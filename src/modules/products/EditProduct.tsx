import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import * as productActions from '../../redux/products/product.actions';
import * as productReducer from '../../redux/products/product.reducer';
import { useSelector, useDispatch } from "react-redux";
import { Product } from './models/Product';
import { AppDispatch } from '../../redux/store';

interface URLParams {
    productId: string;
}

interface IProps {}

interface IState {
    productKey: productReducer.ProductState;
}

interface ChangedField {
    field: string;
    from: any;
    to: any;
}

let EditProduct: React.FC<IProps> = () => {
    const dispatch = useDispatch<AppDispatch>();
    const navigate = useNavigate();
    const { productId } = useParams() as unknown as URLParams;
    const originalProduct = useRef<Product>({});
    const capturedForId = useRef<string>('');
    const [showConfirm, setShowConfirm] = useState(false);
    const [showNoChange, setShowNoChange] = useState(false);
    const [changedFields, setChangedFields] = useState<ChangedField[]>([]);

    const productState: productReducer.ProductState = useSelector((store: IState) => {
        return store.productKey;
    });

    const { selectedProduct, loading, errorMessage } = productState;

    useEffect(() => {
        if (productId) {
            dispatch(productActions.getProduct(productId));
        }
    }, [productId, dispatch]);

    useEffect(() => {
        if (selectedProduct?._id === productId && capturedForId.current !== productId) {
            originalProduct.current = { ...selectedProduct };
            capturedForId.current = productId;
        }
    }, [selectedProduct, productId]);

    const updateInputFields = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        dispatch(productActions.updateInputFields(event.target.name, event.target.value));
    };

    const fieldLabels: Record<string, string> = {
        name: 'Name',
        image: 'Image',
        price: 'Price',
        qty: 'Quantity',
        info: 'Information',
    };

    const submitUpdateProduct = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!productId || !selectedProduct) return;

        const fields: ChangedField[] = [];
        const keys: (keyof Product)[] = ['name', 'image', 'price', 'qty', 'info'];
        keys.forEach(key => {
            const orig = String(originalProduct.current[key] ?? '');
            const curr = String(selectedProduct[key] ?? '');
            if (orig !== curr) {
                fields.push({ field: fieldLabels[key] || key, from: orig, to: curr });
            }
        });

        if (fields.length === 0) {
            setShowNoChange(true);
            return;
        }

        setChangedFields(fields);
        setShowConfirm(true);
    };

    const confirmUpdate = () => {
        setShowConfirm(false);
        dispatch(productActions.updateProduct(selectedProduct, productId, navigate));
    };

    const cancelUpdate = () => {
        setShowConfirm(false);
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

            {showConfirm && (
                <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <div className="modal-header bg-success text-white">
                                <h5 className="modal-title">Confirm Update</h5>
                            </div>
                            <div className="modal-body">
                                <p className="mb-2">The following fields will be updated:</p>
                                <table className="table table-sm table-bordered">
                                    <thead className="table-light">
                                        <tr>
                                            <th>Field</th>
                                            <th>Old Value</th>
                                            <th>New Value</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {changedFields.map((cf, i) => (
                                            <tr key={i}>
                                                <td><strong>{cf.field}</strong></td>
                                                <td className="text-danger">{cf.from}</td>
                                                <td className="text-success">{cf.to}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="modal-footer">
                                <button className="btn btn-secondary btn-sm" onClick={cancelUpdate}>Cancel</button>
                                <button className="btn btn-success btn-sm" onClick={confirmUpdate}>Confirm Update</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {showNoChange && (
                <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <div className="modal-header bg-warning">
                                <h5 className="modal-title">Nothing to Change</h5>
                            </div>
                            <div className="modal-body">
                                <p className="mb-0">No fields were modified. Do you want to go back to the Admin page?</p>
                            </div>
                            <div className="modal-footer">
                                <button className="btn btn-secondary btn-sm" onClick={() => setShowNoChange(false)}>Stay</button>
                                <button className="btn btn-warning btn-sm" onClick={() => navigate('/products/admin')}>Go to Admin</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </React.Fragment>
    );
};

export default EditProduct;
