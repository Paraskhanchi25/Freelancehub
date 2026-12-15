import { useEffect, useMemo } from "react";
import FreelancerCard from "../FreelancerCard/FreelancerCard";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import {
  fetchFreelancers,
  selectAllFreelancers,
  selectTalentStatus,
} from "../../../store/slices/talentSlice";
import "./Freelancers.css";

function Freelancers() {
  const dispatch = useAppDispatch();
  const freelancers = useAppSelector(selectAllFreelancers);
  const talentStatus = useAppSelector(selectTalentStatus);

  useEffect(() => {
    if (talentStatus === "idle") {
      dispatch(fetchFreelancers());
    }
  }, [dispatch, talentStatus]);

  const people = useMemo(() => freelancers.slice(0, 4), [freelancers]);

  return (
    <section className="freelancers">
      <div className="section-heading">
        <p>MEET THE EXPERTS</p>
        <h2>Top freelancers for your next project</h2>
      </div>

      <div className="freelancer-grid">
        {people.map((person) => (
          <FreelancerCard key={person.id} person={person} />
        ))}
      </div>
    </section>
  );
}

export default Freelancers;