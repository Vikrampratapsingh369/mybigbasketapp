import  React from 'react';
interface IProps {}
interface IState {}
let Home:React.FC<IProps> = ({}) => {
    return(
        <React.Fragment>
            <section className="mt-3">
                <div className="container">
                    <div className="row">
                        <div className="col-12">
                            <h1 className="text-center">Home</h1>
                        </div>
                    </div>
                </div>
            </section>

        </React.Fragment>
    )
};
export default Home;