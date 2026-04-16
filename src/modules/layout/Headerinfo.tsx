import React from "react";

interface IProps {}
interface IState {}

let HeaderInfo: React.FunctionComponent<IProps>=({})=>{
    return (
        <React.Fragment>

            <div className="top_header_banner">

                <section className="logo-contact">
                    <div className="container">
                        <div className="row">
                            <div className="col-lg-3 col-md-4 col-sm-6 col-xs-12">
                                <div className="single-top-contact">
                                    <i className="ti-mobile"></i>
                                    <h4><a href="tel:+919818548369">+ 91 9818 548 369</a></h4>
                                </div>
                            </div>
                            <div className="col-lg-3 col-md-4 col-sm-6 col-xs-12">
                                <div className="single-top-contact">
                                    <i className="ti-email"></i>
                                    <h4><a href="mailto:info@artecraftindia.com">info@artecraftindia.com</a></h4>
                                </div>
                            </div>
                            <div className="col-lg-3 col-md-4 col-sm-6 col-xs-12">
                                <div className="single-top-contact">
                                    <i className="ti-alarm-clock"></i>
                                    <h4>Mon to sat Open: 9am - 6pm</h4>
                                </div>
                            </div>
                            <div className="col-lg-3 col-md-4 col-sm-6 col-xs-12">
                                <div className="top_social_profile">
                                  
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
                </div>


        </React.Fragment>
    )
}
export default HeaderInfo;