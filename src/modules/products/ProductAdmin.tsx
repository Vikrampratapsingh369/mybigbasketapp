import React, { useEffect, useState } from 'react';
import {NavLink} from "react-router-dom";
import * as productActions from '../../redux/products/product.actions';
import * as productReducer from '../../redux/products/product.reducer';
import {useDispatch , useSelector} from "react-redux";
import Spinner from "../layout/Spinner";
import { AppDispatch } from '../../redux/store';

interface IProps{}
interface IState{
    productKey : productReducer.ProductState
}

let ProductAdmin:React.FC<IProps> = ({}) => {
    let dispatch = useDispatch<AppDispatch>();
    const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
    const [deleteTargetName, setDeleteTargetName] = useState<string>('');

    let productState:productReducer.ProductState = useSelector((store: IState) => {
        return store.productKey;
    });

    let {products , loading , errorMessage} = productState;

    useEffect(() => {
        dispatch(productActions.getAllProducts());
    }, []);

    const clickDeleteProduct = (productId: string | undefined, productName: string | undefined) => {
        if (productId) {
            setDeleteTargetId(productId);
            setDeleteTargetName(productName || 'this product');
        }
    };

    const confirmDelete = () => {
        if (deleteTargetId) {
            dispatch(productActions.deleteProduct(deleteTargetId));
        }
        setDeleteTargetId(null);
    };

    const cancelDelete = () => {
        setDeleteTargetId(null);
    };

    return(
        <React.Fragment>
            <section className="mt-3">
                <div className="container">
                    <div className="row">
                        <div className="col">
                            <p className="h3 text-success">Admin Dashboard</p>
                            <p>Established in 2017, Arte Craft India has made a well-recognized name as a Manufacturer of Pom Poms, Designer Laces,  Beaded Patches, Beaded Necklines, Designer Tassels And Designer Fringes. Our claim to success is hallmarked by the offered quality products that gained us huge recognizance. We are working towards development through a determined team of people to meet the most stringent requirements of customers and become leaders of tomorrow.</p>
                            <NavLink to={'/products/add'} className="btn btn-success btn-sm">
                                <i className="fa fa-pen"/> New</NavLink>
                        </div>
                    </div>
                </div>
            </section>
            {
                loading ? <Spinner/> : <React.Fragment>
                    {
                        !loading && products.length > 0 ?
                            <section className="mt-3">
                                <div className="container">
                                    <div className="row">
                                        <div className="col">
                                            <table className="table table-hover text-center table-striped shadow">
                                                <thead className="bg-secondary text-white">
                                                <tr>
                                                    <th>SNO</th>
                                                    <th>Product</th>
                                                    <th>Name</th>
                                                    <th>Price</th>
                                                    <th>Available</th>
                                                    <th>Actions</th>
                                                </tr>
                                                </thead>
                                                <tbody>
                                                {
                                                    products.map(product => {
                                                        return(
                                                            <tr key={product._id}>
                                                                <td>{product._id?.substr(product._id?.length - 5)}</td>
                                                                <td>
                                                                    <img src={product.image} alt={''} width={75} height={75}/>
                                                                </td>
                                                                <td>{product.name}</td>
                                                                <td>&#8377;{product.price?.toFixed(2)} / Kg</td>
                                                                <td>{product.qty} kgs</td>
                                                                <td>
                                                                    <NavLink to={`/products/${product._id}`} className="btn btn-primary btn-sm me-1">
                                                                        <i className="fa fa-edit"/>
                                                                    </NavLink>
                                                                    <button
                                                                        className="btn btn-danger btn-sm"
                                                                        onClick={() => clickDeleteProduct(product._id, product.name)}>
                                                                        <i className="fa fa-trash"/>
                                                                    </button>
                                                                </td>
                                                            </tr>
                                                        )
                                                    })
                                                }
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            </section> : null
                    }
                </React.Fragment>
            }

            {deleteTargetId && (
                <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <div className="modal-header bg-danger text-white">
                                <h5 className="modal-title">Confirm Delete</h5>
                            </div>
                            <div className="modal-body">
                                <p>Are you sure you want to delete <strong>{deleteTargetName}</strong>?</p>
                                <p className="text-muted mb-0">This action cannot be undone.</p>
                            </div>
                            <div className="modal-footer">
                                <button className="btn btn-secondary btn-sm" onClick={cancelDelete}>Cancel</button>
                                <button className="btn btn-danger btn-sm" onClick={confirmDelete}>Delete</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </React.Fragment>
    )
}
export default ProductAdmin;
