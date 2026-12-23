package in.edu.quantumuniversity.access.staff;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffProfileRepository extends JpaRepository<StaffProfile, UUID> {
    boolean existsByStaffId(String staffId);
}
