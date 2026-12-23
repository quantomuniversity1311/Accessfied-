package in.edu.quantumuniversity.access.schedule;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PolicyRevisionRepository extends JpaRepository<PolicyRevision, UUID> {
    List<PolicyRevision> findByServiceIdOrderByRevisionNoDesc(UUID serviceId);

    List<PolicyRevision> findByServiceIdAndStatusOrderByEffectiveDateAsc(UUID serviceId, String status);

    @Query("select coalesce(max(p.revisionNo), 0) from PolicyRevision p where p.serviceId = :serviceId")
    int maxRevisionNo(UUID serviceId);
}
